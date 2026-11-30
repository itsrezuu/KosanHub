<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>KosanHub | Property management</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>
<body>
    <main class="page-shell" data-invoice-dashboard>
        <header class="topbar">
            <a class="brand" href="/" aria-label="KosanHub home">
                <span class="brand-mark" aria-hidden="true">K</span>
                <span>Kosan<span class="brand-accent">Hub</span></span>
            </a>
            <span class="topbar-label">PROPERTY MANAGEMENT</span>
        </header>

        <section class="hero">
            <div>
                <p class="eyebrow">KOSANHUB MANAGEMENT</p>
                <h1>Manage your properties.</h1>
                <p class="hero-copy">Keep rooms, tenants, contracts and billing organized in one place.</p>
            </div>
        </section>

        <nav class="resource-nav" aria-label="Management sections">
            <button type="button" class="nav-button active" data-page-target="dashboard" aria-current="page">Dashboard</button>
            <button type="button" class="nav-button" data-page-target="properties">Properties</button>
            <button type="button" class="nav-button" data-page-target="rooms">Rooms</button>
            <button type="button" class="nav-button" data-page-target="tenants">Tenants</button>
            <button type="button" class="nav-button" data-page-target="contracts">Contracts</button>
        </nav>

        <p class="notice" data-notice role="status" aria-live="polite" hidden></p>

        <section class="resource-page" data-page="dashboard">
            <div class="hero dashboard-hero">
                <div>
                    <p class="eyebrow">INVOICE CENTER</p>
                    <h2>Billing, made simple.</h2>
                    <p class="hero-copy">Generate monthly invoices and record tenant payments.</p>
                </div>
                <form class="generate-card" data-generate-form>
                    <label for="invoice-period">Generate monthly invoices</label>
                    <div class="generate-controls">
                        <input id="invoice-period" name="period" type="month" value="{{ now()->format('Y-m') }}" required>
                        <button type="submit" data-generate-button>
                            <span aria-hidden="true">＋</span> Queue invoices
                        </button>
                    </div>
                </form>
            </div>

            <section class="stats" aria-label="Invoice summary">
                <article class="stat-card">
                    <span class="stat-label">TOTAL INVOICES</span>
                    <strong data-stat-total>—</strong>
                    <span class="stat-detail">All periods</span>
                </article>
                <article class="stat-card">
                    <span class="stat-label">PAID</span>
                    <strong data-stat-paid>—</strong>
                    <span class="stat-detail">Successfully settled</span>
                </article>
                <article class="stat-card">
                    <span class="stat-label">UNPAID / OVERDUE</span>
                    <strong data-stat-open>—</strong>
                    <span class="stat-detail">Awaiting payment</span>
                </article>
            </section>

            <section class="invoice-section">
                <div class="section-heading">
                    <div>
                        <h2>Recent invoices</h2>
                        <p>Invoices across all properties and billing periods.</p>
                    </div>
                    <button class="refresh-button" type="button" data-refresh-button>Refresh list</button>
                </div>
                <div class="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Tenant</th>
                                <th>Property / room</th>
                                <th>Period</th>
                                <th>Due date</th>
                                <th>Amount</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody data-invoice-rows>
                            <tr><td class="table-message" colspan="7">Loading invoices…</td></tr>
                        </tbody>
                    </table>
                </div>
            </section>
        </section>

        <section class="resource-page" data-page="properties" hidden>
            <section class="invoice-section">
                <div class="section-heading">
                    <div>
                        <h2>Properties</h2>
                        <p>Manage your boarding house locations.</p>
                    </div>
                    <button class="primary-button" type="button" data-create="properties">Add property</button>
                </div>
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Name</th><th>City</th><th>Address</th><th>Rooms</th><th>Actions</th></tr></thead>
                        <tbody data-resource-rows="properties"><tr><td class="table-message" colspan="5">Loading properties…</td></tr></tbody>
                    </table>
                </div>
            </section>
        </section>

        <section class="resource-page" data-page="rooms" hidden>
            <section class="invoice-section">
                <div class="section-heading">
                    <div>
                        <h2>Rooms</h2>
                        <p>Track room availability and monthly rent.</p>
                    </div>
                    <button class="primary-button" type="button" data-create="rooms">Add room</button>
                </div>
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Room</th><th>Property</th><th>Monthly rent</th><th>Status</th><th>Actions</th></tr></thead>
                        <tbody data-resource-rows="rooms"><tr><td class="table-message" colspan="5">Loading rooms…</td></tr></tbody>
                    </table>
                </div>
            </section>
        </section>

        <section class="resource-page" data-page="tenants" hidden>
            <section class="invoice-section">
                <div class="section-heading">
                    <div>
                        <h2>Tenants</h2>
                        <p>Manage tenant contact details.</p>
                    </div>
                    <button class="primary-button" type="button" data-create="tenants">Add tenant</button>
                </div>
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>ID card</th><th>Actions</th></tr></thead>
                        <tbody data-resource-rows="tenants"><tr><td class="table-message" colspan="5">Loading tenants…</td></tr></tbody>
                    </table>
                </div>
            </section>
        </section>

        <section class="resource-page" data-page="contracts" hidden>
            <section class="invoice-section">
                <div class="section-heading">
                    <div>
                        <h2>Contracts</h2>
                        <p>Create, update and end room rental agreements.</p>
                    </div>
                    <button class="primary-button" type="button" data-create="contracts">Add contract</button>
                </div>
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Tenant</th><th>Property / room</th><th>Dates</th><th>Monthly rent</th><th>Status</th><th>Actions</th></tr></thead>
                        <tbody data-resource-rows="contracts"><tr><td class="table-message" colspan="6">Loading contracts…</td></tr></tbody>
                    </table>
                </div>
            </section>
        </section>

        <dialog class="editor-dialog" data-editor-dialog>
            <form class="editor-form" data-editor-form>
                <div class="dialog-heading">
                    <div>
                        <p class="eyebrow">KOSANHUB</p>
                        <h2 data-dialog-title></h2>
                    </div>
                    <button class="icon-button" type="button" data-close-dialog aria-label="Close dialog">×</button>
                </div>
                <div class="form-error" data-form-error role="alert" hidden></div>
                <div class="form-fields" data-form-fields></div>
                <div class="dialog-actions">
                    <button class="refresh-button" type="button" data-close-dialog>Cancel</button>
                    <button class="primary-button" type="submit" data-save-button>Save</button>
                </div>
            </form>
        </dialog>

        <footer>Simple, thoughtful management for your boarding house.</footer>
    </main>
</body>
</html>
