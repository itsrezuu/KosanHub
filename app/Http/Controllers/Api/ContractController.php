<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Contract;
use App\Models\Room;
use App\Services\ContractService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ContractController extends Controller
{
    public function __construct(
        protected ContractService $contractService
    ) {}

    public function index(Request $request)
    {
        $query = Contract::with(['room.property', 'tenant'])->withCount('invoices');

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        return response()->json($query->latest()->get());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'room_id' => 'required|exists:rooms,id',
            'tenant_id' => 'required|exists:tenants,id',
            'start_date' => 'required|date',
            'end_date' => 'nullable|date|after:start_date',
            'monthly_rent' => 'nullable|numeric|min:0',
            'notes' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($data) {
            $room = Room::query()
                ->lockForUpdate()
                ->findOrFail($data['room_id']);

            if ($room->activeContract()->exists()) {
                return response()->json([
                    'message' => 'Kamar ini sudah memiliki kontrak aktif. Tidak boleh double booking.',
                ], 422);
            }

            if ($room->status !== 'available') {
                return response()->json([
                    'message' => 'Kamar tidak tersedia (status: '.$room->status.').',
                ], 422);
            }

            $contract = Contract::create([
                'room_id' => $data['room_id'],
                'tenant_id' => $data['tenant_id'],
                'start_date' => $data['start_date'],
                'end_date' => $data['end_date'] ?? null,
                'monthly_rent' => $data['monthly_rent'] ?? $room->monthly_rent,
                'status' => 'active',
                'notes' => $data['notes'] ?? null,
            ]);

            $room->update(['status' => 'occupied']);

            return response()->json(
                $contract->load(['room.property', 'tenant']),
                201
            );
        });
    }

    public function show(Contract $contract)
    {
        return response()->json(
            $contract->load(['room.property', 'tenant', 'invoices.payments'])
        );
    }

    public function update(Request $request, Contract $contract): JsonResponse
    {
        $data = $request->validate([
            'room_id' => 'sometimes|required|exists:rooms,id',
            'tenant_id' => 'sometimes|required|exists:tenants,id',
            'start_date' => 'sometimes|required|date',
            'end_date' => 'sometimes|nullable|date',
            'monthly_rent' => 'sometimes|required|numeric|min:0',
            'notes' => 'sometimes|nullable|string',
        ]);

        return DB::transaction(function () use ($contract, $data): JsonResponse {
            $contract = Contract::query()
                ->lockForUpdate()
                ->findOrFail($contract->id);

            if ($contract->status !== 'active') {
                return response()->json([
                    'message' => 'Hanya kontrak aktif yang bisa diubah.',
                ], 422);
            }

            if (
                $contract->invoices()->exists()
                && array_intersect(['room_id', 'tenant_id', 'start_date'], array_keys($data)) !== []
            ) {
                return response()->json([
                    'message' => 'Kamar, penyewa, dan tanggal mulai tidak bisa diubah setelah tagihan dibuat.',
                ], 422);
            }

            $startDate = $data['start_date'] ?? $contract->start_date->toDateString();
            $endDate = array_key_exists('end_date', $data)
                ? $data['end_date']
                : $contract->end_date?->toDateString();

            if ($endDate !== null && Carbon::parse($endDate)->lt(Carbon::parse($startDate))) {
                throw ValidationException::withMessages([
                    'end_date' => ['Tanggal selesai harus sama atau setelah tanggal mulai.'],
                ]);
            }

            $currentRoomId = (int) $contract->room_id;
            $newRoomId = (int) ($data['room_id'] ?? $currentRoomId);

            if ($newRoomId !== $currentRoomId) {
                $rooms = Room::query()
                    ->whereKey([$currentRoomId, $newRoomId])
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');
                $currentRoom = $rooms->get($currentRoomId);
                $newRoom = $rooms->get($newRoomId);

                if ($currentRoom === null || $newRoom === null) {
                    return response()->json([
                        'message' => 'Kamar yang dipilih tidak lagi tersedia.',
                    ], 422);
                }

                if ($newRoom->status !== 'available' || $newRoom->activeContract()->exists()) {
                    return response()->json([
                        'message' => 'Kamar tujuan tidak tersedia untuk kontrak aktif.',
                    ], 422);
                }

                $currentRoom->update(['status' => 'available']);
                $newRoom->update(['status' => 'occupied']);
            }

            $contract->update($data);

            return response()->json(
                $contract->fresh(['room.property', 'tenant'])->loadCount('invoices')
            );
        });
    }

    public function end(Contract $contract, Request $request)
    {
        $data = $request->validate([
            'end_date' => 'nullable|date',
        ]);

        return DB::transaction(function () use ($contract, $data) {
            $contract = Contract::query()
                ->lockForUpdate()
                ->findOrFail($contract->id);

            if ($contract->status !== 'active') {
                return response()->json([
                    'message' => 'Hanya kontrak aktif yang bisa diakhiri.',
                ], 422);
            }

            $endDate = $data['end_date'] ?? now()->toDateString();

            if (Carbon::parse($endDate)->lt($contract->start_date)) {
                throw ValidationException::withMessages([
                    'end_date' => ['Tanggal selesai harus sama atau setelah tanggal mulai.'],
                ]);
            }

            $room = Room::query()
                ->lockForUpdate()
                ->findOrFail($contract->room_id);
            $contract->update([
                'status' => 'ended',
                'end_date' => $endDate,
            ]);
            $room->update(['status' => 'available']);

            return response()->json(
                $contract->fresh(['room.property', 'tenant'])
            );
        });
    }

    public function destroy(Contract $contract)
    {
        return DB::transaction(function () use ($contract) {
            $contract = Contract::query()
                ->lockForUpdate()
                ->findOrFail($contract->id);

            if ($contract->invoices()->exists()) {
                return response()->json([
                    'message' => 'Kontrak dengan riwayat tagihan tidak bisa dihapus.',
                ], 422);
            }

            if ($contract->status === 'active') {
                $room = Room::query()
                    ->lockForUpdate()
                    ->findOrFail($contract->room_id);
                $room->update(['status' => 'available']);
            }

            $contract->delete();

            return response()->json(['message' => 'Contract deleted']);
        });
    }
}
