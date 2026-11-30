import './bootstrap';

const dashboard = document.querySelector('[data-invoice-dashboard]');

if (dashboard) {
    const notice = dashboard.querySelector('[data-notice]');
    const invoiceRows = dashboard.querySelector('[data-invoice-rows]');
    const editorDialog = dashboard.querySelector('[data-editor-dialog]');
    const editorForm = dashboard.querySelector('[data-editor-form]');
    const formFields = dashboard.querySelector('[data-form-fields]');
    const formError = dashboard.querySelector('[data-form-error]');
    const saveButton = dashboard.querySelector('[data-save-button]');
    const records = {};
    let activePage = 'dashboard';
    let editorContext = null;

    const resourceDefinitions = {
        properties: {
            endpoint: '/api/properties',
            title: 'property',
            fields: [
                { name: 'name', label: 'Property name', required: true, maxLength: 255 },
                { name: 'address', label: 'Address', type: 'textarea', required: true, maxLength: 255, fullWidth: true },
                { name: 'city', label: 'City', required: true, defaultValue: 'Surabaya', maxLength: 100 },
            ],
            columns: [
                (record) => record.name,
                (record) => record.city,
                (record) => record.address,
                (record) => record.rooms_count,
            ],
        },
        rooms: {
            endpoint: '/api/rooms',
            title: 'room',
            fields: (record) => [
                {
                    name: 'property_id',
                    label: 'Property',
                    type: 'select',
                    required: true,
                    options: (row) => (records.properties || [])
                        .map((property) => ({ value: property.id, label: property.name }))
                        .filter((option) => !row || row.contracts_count === 0 || option.value === row.property_id),
                    visible: (row) => !row || row.contracts_count === 0,
                },
                { name: 'room_number', label: 'Room number', required: true, maxLength: 50 },
                { name: 'monthly_rent', label: 'Monthly rent (IDR)', type: 'number', required: true, min: 0, step: '0.01' },
                {
                    name: 'status',
                    label: 'Status',
                    type: 'select',
                    required: true,
                    defaultValue: 'available',
                    options: () => [
                        { value: 'available', label: 'Available' },
                        { value: 'maintenance', label: 'Maintenance' },
                    ],
                    visible: (row) => !row || !row.active_contract,
                },
            ],
            columns: [
                (record) => record.room_number,
                (record) => record.property?.name,
                (record) => formatCurrency(record.monthly_rent),
                (record) => statusBadge(record.status),
            ],
        },
        tenants: {
            endpoint: '/api/tenants',
            title: 'tenant',
            fields: [
                { name: 'name', label: 'Full name', required: true, maxLength: 255 },
                { name: 'phone', label: 'Phone', maxLength: 20 },
                { name: 'email', label: 'Email', type: 'email', maxLength: 255 },
                { name: 'id_card_number', label: 'ID card number', maxLength: 30 },
            ],
            columns: [
                (record) => record.name,
                (record) => record.phone,
                (record) => record.email,
                (record) => record.id_card_number,
            ],
        },
        contracts: {
            endpoint: '/api/contracts',
            title: 'contract',
            fields: (record) => [
                {
                    name: 'room_id',
                    label: 'Available room',
                    type: 'select',
                    required: true,
                    options: (row) => (records.rooms || [])
                        .filter((room) => room.status === 'available' || room.id === row?.room_id)
                        .map((room) => ({
                            value: room.id,
                            label: `${room.property?.name || 'Property'} · ${room.room_number}`,
                        })),
                    visible: (row) => !row || !row.invoices_count,
                },
                {
                    name: 'tenant_id',
                    label: 'Tenant',
                    type: 'select',
                    required: true,
                    options: () => (records.tenants || [])
                        .map((tenant) => ({ value: tenant.id, label: tenant.name })),
                    visible: (row) => !row || !row.invoices_count,
                },
                {
                    name: 'start_date',
                    label: 'Start date',
                    type: 'date',
                    required: true,
                    visible: (row) => !row || !row.invoices_count,
                },
                { name: 'end_date', label: 'End date', type: 'date' },
                {
                    name: 'monthly_rent',
                    label: 'Monthly rent (IDR)',
                    type: 'number',
                    required: true,
                    min: 0,
                    step: '0.01',
                    defaultValue: (row) => row?.room?.monthly_rent || '',
                },
                { name: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
            ],
            columns: [
                (record) => record.tenant?.name,
                (record) => [record.room?.property?.name, record.room?.room_number].filter(Boolean).join(' · '),
                (record) => [formatDate(record.start_date), formatDate(record.end_date)].filter(Boolean).join(' – '),
                (record) => formatCurrency(record.monthly_rent),
                (record) => statusBadge(record.status),
            ],
        },
    };

    function showNotice(message, isError = false) {
        notice.textContent = message;
        notice.classList.toggle('error', isError);
        notice.hidden = false;
    }

    function formatCurrency(value) {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(Number(value) || 0);
    }

    function formatDate(value) {
        return value ? String(value).slice(0, 10) : '';
    }

    function errorMessage(payload, fallback) {
        const messages = Object.values(payload.errors || {}).flat();
        return messages.length ? messages.join(' ') : payload.message || fallback;
    }

    async function requestJson(url, options = {}) {
        const response = await fetch(url, {
            headers: {
                Accept: 'application/json',
                ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            },
            ...options,
        });
        const payload = await response.json();

        if (!response.ok) {
            throw new Error(errorMessage(payload, 'The request could not be completed.'));
        }

        return payload;
    }

    function appendTextCell(row, value) {
        const cell = document.createElement('td');
        cell.textContent = value === null || value === undefined || value === '' ? '—' : value;
        row.append(cell);
        return cell;
    }

    function statusBadge(status) {
        const badge = document.createElement('span');
        badge.className = `status-pill ${status || ''}`;
        badge.textContent = status || 'Unknown';
        return badge;
    }

    function renderEmptyRow(tbody, columnCount, message) {
        tbody.replaceChildren();
        const row = document.createElement('tr');
        const cell = appendTextCell(row, message);
        cell.colSpan = columnCount;
        cell.className = 'table-message';
        tbody.append(row);
    }

    function appendAction(row, label, action, style = 'secondary') {
        const cell = row.querySelector('[data-actions-cell]') || document.createElement('td');
        cell.dataset.actionsCell = '';
        cell.className = 'row-actions';
        if (!cell.isConnected) {
            row.append(cell);
        }

        const button = document.createElement('button');
        button.type = 'button';
        button.className = `action-button ${style}`;
        button.textContent = label;
        button.dataset.action = action;
        cell.append(button);
    }

    function renderResource(resource) {
        const definition = resourceDefinitions[resource];
        const tbody = dashboard.querySelector(`[data-resource-rows="${resource}"]`);
        const resourceRecords = records[resource] || [];

        if (resourceRecords.length === 0) {
            renderEmptyRow(tbody, definition.columns.length + 1, `No ${resource} found.`);
            return;
        }

        tbody.replaceChildren();
        resourceRecords.forEach((record) => {
            const row = document.createElement('tr');
            row.dataset.recordId = record.id;
            definition.columns.forEach((column) => {
                const value = column(record);
                if (value instanceof Node) {
                    const cell = document.createElement('td');
                    cell.append(value);
                    row.append(cell);
                } else {
                    appendTextCell(row, value);
                }
            });

            if (resource === 'contracts') {
                if (record.status === 'active') {
                    appendAction(row, 'Edit', 'edit');
                    appendAction(row, 'End', 'end');
                }
                if (!record.invoices_count) {
                    appendAction(row, 'Delete', 'delete', 'danger');
                }
            } else if (resource === 'properties') {
                appendAction(row, 'Edit', 'edit');
                if (!record.rooms_count) {
                    appendAction(row, 'Delete', 'delete', 'danger');
                }
            } else if (resource === 'rooms') {
                appendAction(row, 'Edit', 'edit');
                if (!record.contracts_count) {
                    appendAction(row, 'Delete', 'delete', 'danger');
                }
            } else {
                appendAction(row, 'Edit', 'edit');
                if (!record.contracts_count) {
                    appendAction(row, 'Delete', 'delete', 'danger');
                }
            }

            const actionsCell = row.querySelector('[data-actions-cell]');
            if (!actionsCell) {
                appendTextCell(row, '—');
            }
            tbody.append(row);
        });
    }

    async function loadResource(resource) {
        const definition = resourceDefinitions[resource];
        const tbody = dashboard.querySelector(`[data-resource-rows="${resource}"]`);
        const columnCount = definition.columns.length + 1;
        renderEmptyRow(tbody, columnCount, `Loading ${resource}…`);

        try {
            records[resource] = await requestJson(definition.endpoint);
            renderResource(resource);
            return records[resource];
        } catch (error) {
            renderEmptyRow(tbody, columnCount, error.message);
            showNotice(error.message, true);
            throw error;
        }
    }

    async function loadInvoices() {
        renderEmptyRow(invoiceRows, 7, 'Loading invoices…');

        try {
            const invoices = await requestJson('/api/invoices');
            const paidCount = invoices.filter((invoice) => invoice.status === 'paid').length;
            const openCount = invoices.filter((invoice) => ['unpaid', 'overdue'].includes(invoice.status)).length;

            dashboard.querySelector('[data-stat-total]').textContent = invoices.length;
            dashboard.querySelector('[data-stat-paid]').textContent = paidCount;
            dashboard.querySelector('[data-stat-open]').textContent = openCount;
            invoiceRows.replaceChildren();

            if (invoices.length === 0) {
                renderEmptyRow(invoiceRows, 7, 'No invoices yet. Queue a monthly generation to get started.');
                return;
            }

            invoices.forEach((invoice) => {
                const row = document.createElement('tr');
                const contract = invoice.contract || {};
                const room = contract.room || {};
                const property = room.property || {};
                appendTextCell(row, contract.tenant?.name);
                appendTextCell(row, [property.name, room.room_number].filter(Boolean).join(' · '));
                appendTextCell(row, invoice.period);
                appendTextCell(row, formatDate(invoice.due_date));
                appendTextCell(row, formatCurrency(invoice.total));
                const statusCell = document.createElement('td');
                statusCell.append(statusBadge(invoice.status));
                row.append(statusCell);

                const actionsCell = document.createElement('td');
                if (['unpaid', 'overdue'].includes(invoice.status)) {
                    const payButton = document.createElement('button');
                    payButton.type = 'button';
                    payButton.className = 'action-button';
                    payButton.textContent = 'Record payment';
                    payButton.dataset.payInvoice = invoice.id;
                    actionsCell.append(payButton);
                } else {
                    actionsCell.textContent = '—';
                }
                row.append(actionsCell);
                invoiceRows.append(row);
            });
        } catch (error) {
            renderEmptyRow(invoiceRows, 7, error.message);
            showNotice(error.message, true);
        }
    }

    function fieldValue(field, record) {
        const value = record?.[field.name];
        if (value !== undefined && value !== null) {
            return field.type === 'date' ? formatDate(value) : value;
        }

        return typeof field.defaultValue === 'function'
            ? field.defaultValue(record)
            : field.defaultValue ?? '';
    }

    function createFormField(field, record) {
        const wrapper = document.createElement('div');
        wrapper.className = `form-field${field.fullWidth ? ' full-width' : ''}`;

        const label = document.createElement('label');
        label.htmlFor = `field-${field.name}`;
        label.textContent = field.label;
        wrapper.append(label);

        let input;
        if (field.type === 'textarea') {
            input = document.createElement('textarea');
            if (field.maxLength) {
                input.maxLength = field.maxLength;
            }
        } else if (field.type === 'select') {
            input = document.createElement('select');
            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = `Select ${field.label.toLowerCase()}`;
            input.append(placeholder);

            field.options(record).forEach((optionData) => {
                const option = document.createElement('option');
                option.value = optionData.value;
                option.textContent = optionData.label;
                input.append(option);
            });
        } else {
            input = document.createElement('input');
            input.type = field.type || 'text';
            if (field.maxLength) {
                input.maxLength = field.maxLength;
            }
            if (field.min !== undefined) {
                input.min = field.min;
            }
            if (field.step) {
                input.step = field.step;
            }
        }

        input.id = `field-${field.name}`;
        input.name = field.name;
        input.required = Boolean(field.required);
        input.value = fieldValue(field, record);
        wrapper.append(input);
        return wrapper;
    }

    async function openEditor(resource, record = null, mode = 'resource') {
        if (resource === 'rooms') {
            await loadResource('properties');
        }
        if (resource === 'contracts') {
            await Promise.all([loadResource('rooms'), loadResource('tenants')]);
        }

        const definition = resourceDefinitions[resource];
        const fields = typeof definition.fields === 'function'
            ? definition.fields(record)
            : definition.fields;
        editorContext = { resource, record, mode };
        formError.hidden = true;
        formError.textContent = '';
        formFields.replaceChildren();
        dashboard.querySelector('[data-dialog-title]').textContent = record
            ? `Edit ${definition.title}`
            : `Add ${definition.title}`;
        saveButton.textContent = record ? 'Save changes' : 'Create';

        fields
            .filter((field) => !field.visible || field.visible(record))
            .forEach((field) => formFields.append(createFormField(field, record)));

        if (resource === 'contracts' && !record) {
            formFields.querySelector('[name="room_id"]').addEventListener('change', (event) => {
                const room = (records.rooms || []).find(
                    (availableRoom) => String(availableRoom.id) === event.currentTarget.value,
                );
                if (room) {
                    formFields.querySelector('[name="monthly_rent"]').value = room.monthly_rent;
                }
            });
        }

        editorDialog.showModal();
    }

    async function openPaymentEditor(invoiceId) {
        const invoice = await requestJson(`/api/invoices/${invoiceId}`);
        const paidAmount = (invoice.payments || []).reduce((total, payment) => total + Number(payment.amount), 0);
        const remainingAmount = Math.max(0, Number(invoice.total) - paidAmount);
        const paidAt = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 10);

        editorContext = { mode: 'payment', invoiceId };
        formError.hidden = true;
        formError.textContent = '';
        formFields.replaceChildren(
            createFormField({
                name: 'amount',
                label: 'Payment amount (IDR)',
                type: 'number',
                required: true,
                min: 1,
                step: '0.01',
                defaultValue: remainingAmount,
            }),
            createFormField({
                name: 'paid_at',
                label: 'Payment date',
                type: 'date',
                defaultValue: paidAt,
            }),
            createFormField({
                name: 'method',
                label: 'Payment method',
                type: 'select',
                defaultValue: 'transfer',
                options: () => [
                    { value: 'transfer', label: 'Bank transfer' },
                    { value: 'cash', label: 'Cash' },
                    { value: 'e-wallet', label: 'E-wallet' },
                ],
            }),
            createFormField({ name: 'reference', label: 'Reference', maxLength: 100 }),
            createFormField({ name: 'note', label: 'Note', type: 'textarea', fullWidth: true }),
        );
        dashboard.querySelector('[data-dialog-title]').textContent = 'Record payment';
        saveButton.textContent = 'Save payment';
        editorDialog.showModal();
    }

    function formPayload(form) {
        const payload = {};
        new FormData(form).forEach((value, key) => {
            if (['room_id', 'tenant_id', 'property_id'].includes(key)) {
                payload[key] = value === '' ? null : Number(value);
            } else if (key === 'monthly_rent' || key === 'amount') {
                payload[key] = value === '' ? null : Number(value);
            } else {
                payload[key] = value === '' ? null : value;
            }
        });
        return payload;
    }

    async function refreshAfterMutation(resource) {
        if (resource === 'contracts') {
            await Promise.all([loadResource('contracts'), loadResource('rooms')]);
            return;
        }
        await loadResource(resource);
    }

    async function submitEditor(event) {
        event.preventDefault();
        if (!editorContext) {
            return;
        }

        saveButton.disabled = true;
        formError.hidden = true;

        try {
            const payload = formPayload(editorForm);
            if (editorContext.mode === 'payment') {
                await requestJson(`/api/invoices/${editorContext.invoiceId}/pay`, {
                    method: 'POST',
                    body: JSON.stringify(payload),
                });
                editorDialog.close();
                showNotice('Payment recorded successfully.');
                await loadInvoices();
                return;
            }

            const { resource, record } = editorContext;
            const definition = resourceDefinitions[resource];
            const method = record ? 'PUT' : 'POST';
            const endpoint = record ? `${definition.endpoint}/${record.id}` : definition.endpoint;
            await requestJson(endpoint, { method, body: JSON.stringify(payload) });
            editorDialog.close();
            showNotice(`${definition.title[0].toUpperCase()}${definition.title.slice(1)} ${record ? 'updated' : 'created'} successfully.`);
            await refreshAfterMutation(resource);
        } catch (error) {
            formError.textContent = error.message;
            formError.hidden = false;
        } finally {
            saveButton.disabled = false;
        }
    }

    async function deleteResource(resource, record) {
        const definition = resourceDefinitions[resource];
        if (!window.confirm(`Delete this ${definition.title}? This cannot be undone.`)) {
            return;
        }

        try {
            await requestJson(`${definition.endpoint}/${record.id}`, { method: 'DELETE' });
            showNotice(`${definition.title[0].toUpperCase()}${definition.title.slice(1)} deleted successfully.`);
            await refreshAfterMutation(resource);
        } catch (error) {
            showNotice(error.message, true);
        }
    }

    async function endContract(contract) {
        if (!window.confirm(`End the contract for ${contract.tenant?.name || 'this tenant'}? The room will become available.`)) {
            return;
        }

        try {
            await requestJson(`/api/contracts/${contract.id}/end`, {
                method: 'POST',
                body: JSON.stringify({}),
            });
            showNotice('Contract ended successfully.');
            await refreshAfterMutation('contracts');
        } catch (error) {
            showNotice(error.message, true);
        }
    }

    async function setPage(page) {
        activePage = page;
        dashboard.querySelectorAll('[data-page]').forEach((section) => {
            section.hidden = section.dataset.page !== page;
        });
        dashboard.querySelectorAll('[data-page-target]').forEach((button) => {
            const isActive = button.dataset.pageTarget === page;
            button.classList.toggle('active', isActive);
            if (isActive) {
                button.setAttribute('aria-current', 'page');
            } else {
                button.removeAttribute('aria-current');
            }
        });

        if (page === 'dashboard') {
            await loadInvoices();
        } else if (resourceDefinitions[page]) {
            await loadResource(page);
        }
    }

    dashboard.querySelector('[data-generate-form]').addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = dashboard.querySelector('[data-generate-button]');
        button.disabled = true;
        notice.hidden = true;

        try {
            const period = new FormData(event.currentTarget).get('period');
            const result = await requestJson('/api/invoices/generate-monthly', {
                method: 'POST',
                body: JSON.stringify({ period }),
            });
            showNotice(`Invoice generation for ${result.period} was added to the queue. Refresh the list after the worker finishes.`);
        } catch (error) {
            showNotice(error.message, true);
        } finally {
            button.disabled = false;
        }
    });

    dashboard.querySelector('[data-refresh-button]').addEventListener('click', loadInvoices);
    editorForm.addEventListener('submit', submitEditor);
    dashboard.querySelectorAll('[data-close-dialog]').forEach((button) => {
        button.addEventListener('click', () => editorDialog.close());
    });
    dashboard.querySelectorAll('[data-page-target]').forEach((button) => {
        button.addEventListener('click', () => {
            setPage(button.dataset.pageTarget).catch((error) => showNotice(error.message, true));
        });
    });
    dashboard.querySelectorAll('[data-create]').forEach((button) => {
        button.addEventListener('click', () => openEditor(button.dataset.create).catch((error) => showNotice(error.message, true)));
    });

    dashboard.addEventListener('click', (event) => {
        const actionButton = event.target.closest('[data-action], [data-pay-invoice]');
        if (!actionButton) {
            return;
        }

        if (actionButton.dataset.payInvoice) {
            openPaymentEditor(actionButton.dataset.payInvoice)
                .catch((error) => showNotice(error.message, true));
            return;
        }

        const row = actionButton.closest('tr');
        const resource = row?.closest('[data-resource-rows]')?.dataset.resourceRows;
        const record = (records[resource] || []).find((item) => String(item.id) === row?.dataset.recordId);
        if (!record) {
            return;
        }

        if (actionButton.dataset.action === 'edit') {
            openEditor(resource, record).catch((error) => showNotice(error.message, true));
        } else if (actionButton.dataset.action === 'delete') {
            deleteResource(resource, record);
        } else if (actionButton.dataset.action === 'end') {
            endContract(record);
        }
    });
    loadInvoices();
}
