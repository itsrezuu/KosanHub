<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Room;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class RoomController extends Controller
{
    public function index(Request $request)
    {
        $query = Room::with(['property', 'activeContract.tenant'])
            ->withCount('contracts');

        if ($request->filled('property_id')) {
            $query->where('property_id', $request->property_id);
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        return response()->json($query->latest()->get());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'property_id' => 'required|exists:properties,id',
            'room_number' => [
                'required',
                'string',
                'max:50',
                Rule::unique('rooms', 'room_number')
                    ->where('property_id', $request->input('property_id')),
            ],
            'monthly_rent' => 'required|numeric|min:0',
            'status' => 'nullable|in:available,maintenance',
            'floor' => 'nullable|integer|min:0',
            'description' => 'nullable|string',
        ]);

        $room = Room::create($data);

        return response()->json($room->load('property'), 201);
    }

    public function show(Room $room)
    {
        return response()->json(
            $room->load(['property', 'contracts.tenant', 'activeContract.tenant'])
        );
    }

    public function update(Request $request, Room $room)
    {
        $data = $request->validate([
            'property_id' => 'sometimes|required|exists:properties,id',
            'room_number' => [
                'sometimes',
                'required',
                'string',
                'max:50',
                Rule::unique('rooms', 'room_number')
                    ->where('property_id', $request->input('property_id', $room->property_id))
                    ->ignore($room->id),
            ],
            'monthly_rent' => 'sometimes|required|numeric|min:0',
            'status' => 'sometimes|in:available,maintenance',
            'floor' => 'nullable|integer|min:0',
            'description' => 'nullable|string',
        ]);

        $propertyId = $data['property_id'] ?? $room->property_id;
        $roomNumber = $data['room_number'] ?? $room->room_number;
        $duplicateRoomNumberExists = Room::query()
            ->where('property_id', $propertyId)
            ->where('room_number', $roomNumber)
            ->where('id', '!=', $room->id)
            ->exists();

        if ($duplicateRoomNumberExists) {
            return response()->json([
                'message' => 'Nomor kamar sudah ada di properti ini.',
            ], 422);
        }

        if (
            $room->contracts()->exists()
            && isset($data['property_id'])
            && (int) $data['property_id'] !== (int) $room->property_id
        ) {
            return response()->json([
                'message' => 'Properti kamar tidak bisa diubah karena kamar sudah memiliki riwayat kontrak.',
            ], 422);
        }

        if ($room->activeContract()->exists() && isset($data['status'])) {
            return response()->json([
                'message' => 'Status kamar dengan kontrak aktif harus tetap occupied.',
            ], 422);
        }

        $room->update($data);

        return response()->json($room->load('property'));
    }

    public function destroy(Room $room)
    {
        if ($room->contracts()->exists()) {
            return response()->json([
                'message' => 'Tidak bisa hapus kamar yang masih memiliki riwayat kontrak.',
            ], 422);
        }

        $room->delete();

        return response()->json(['message' => 'Room deleted']);
    }
}
