/**
 * Subscription Management App - Logic
 */

// --- Data Model & Storage ---

const DB_KEY = 'subs_data_v1';

const defaultData = {
    subscriptions: []
};

// Start ID counter based on timestamp to avoid collision
const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);

function loadData() {
    const json = localStorage.getItem(DB_KEY);
    return json ? JSON.parse(json) : { ...defaultData };
}

function saveData(data) {
    localStorage.setItem(DB_KEY, JSON.stringify(data));
}

// --- Logic & Calculations ---

function calculateNextPayment(start, cycle) {
    const startDate = new Date(start);
    const today = new Date();
    let next = new Date(startDate);

    // Simple logic: add cycle until > today
    // (A more robust version might handle specific day-of-month logic)
    while (next <= today) {
        if (cycle === 'monthly') {
            next.setMonth(next.getMonth() + 1);
        } else if (cycle === 'yearly') {
            next.setFullYear(next.getFullYear() + 1);
        } else if (cycle === 'weekly') {
            next.setDate(next.getDate() + 7);
        }
    }
    return next;
}

function getMonthlyCost(price, cycle) {
    price = Number(price);
    if (cycle === 'monthly') return price;
    if (cycle === 'yearly') return price / 12;
    if (cycle === 'weekly') return price * 4.33; // Approx weeks in month
    return 0;
}

function getYearlyCost(price, cycle) {
    price = Number(price);
    if (cycle === 'monthly') return price * 12;
    if (cycle === 'yearly') return price;
    if (cycle === 'weekly') return price * 52;
    return 0;
}

// --- UI Controller ---

const app = {
    data: loadData(),
    chartInstance: null,

    init() {
        this.cacheDOM();
        this.bindEvents();
        this.render();
        this.checkNotifications();
    },

    cacheDOM() {
        // ... (existing cacheDOM code is fine, assuming it finds elements)
        this.dom = {
            views: document.querySelectorAll('.view'),
            navItems: document.querySelectorAll('.nav-item'),
            fabAdd: document.getElementById('fab-add'),
            addBtnHeader: document.getElementById('add-btn-header'),

            // Dashboard
            totalMonthly: document.getElementById('total-monthly-amount'),
            totalYearly: document.getElementById('total-yearly-amount'),
            upcomingList: document.getElementById('upcoming-list'),
            chartCanvas: document.getElementById('category-chart'),

            // List
            subList: document.getElementById('subscription-list'),

            // Form
            formView: document.getElementById('form-view'),
            subForm: document.getElementById('sub-form'),
            formTitle: document.getElementById('form-title'),
            cancelBtn: document.getElementById('cancel-btn'),
            saveBtn: document.getElementById('save-btn'),
            deleteBtn: document.getElementById('delete-btn'),

            // Inputs
            editIdInput: document.getElementById('edit-id'),
            nameInput: document.getElementById('service-name'),
            categoryInput: document.getElementById('category'),
            priceInput: document.getElementById('price'),
            cycleInput: document.getElementById('cycle'),
            monthlyInput: document.getElementById('monthly-cost'),
            startInput: document.getElementById('first-payment'),
            trialEndInput: document.getElementById('free-trial-end'),
            memoInput: document.getElementById('memo'),
            notifyInput: document.getElementById('notify-toggle'),
        };
    },

    bindEvents() {
        // Navigation
        this.dom.navItems.forEach(item => {
            if (item.dataset.target) {
                item.addEventListener('click', (e) => this.switchView(item.dataset.target));
            }
        });

        // Add Button
        if (this.dom.fabAdd) {
            this.dom.fabAdd.addEventListener('click', (e) => this.openForm());
        }

        if (this.dom.addBtnHeader) {
            this.dom.addBtnHeader.addEventListener('click', () => this.openForm());
        }

        // Form Actions
        if (this.dom.cancelBtn) this.dom.cancelBtn.addEventListener('click', () => this.closeForm());
        // Bind both save buttons if they exist (header one removed but kept for safety, bottom one added)
        if (this.dom.saveBtn) this.dom.saveBtn.addEventListener('click', (e) => this.handleSave(e));

        const saveBtnBottom = document.getElementById('save-btn-bottom');
        if (saveBtnBottom) saveBtnBottom.addEventListener('click', (e) => this.handleSave(e));

        if (this.dom.deleteBtn) this.dom.deleteBtn.addEventListener('click', () => this.handleDelete());

        // Price/Cycle <-> Monthly Sync
        const updateMonthly = () => {
            const price = Number(this.dom.priceInput.value);
            const cycle = this.dom.cycleInput.value;
            const monthly = getMonthlyCost(price, cycle);
            this.dom.monthlyInput.value = Math.round(monthly);
        };

        const updatePrice = () => {
            const monthly = Number(this.dom.monthlyInput.value);
            const cycle = this.dom.cycleInput.value;

            let price = 0;
            if (cycle === 'monthly') price = monthly;
            if (cycle === 'yearly') price = monthly * 12;
            if (cycle === 'weekly') price = monthly / 4.33;

            this.dom.priceInput.value = Math.round(price);
        };

        this.dom.priceInput.addEventListener('input', updateMonthly);
        this.dom.cycleInput.addEventListener('change', updateMonthly);
        this.dom.monthlyInput.addEventListener('input', updatePrice);
    },

    render() {
        const subs = this.data.subscriptions;

        // 1. Calculate Totals
        let mTotal = 0;
        let yTotal = 0;
        subs.forEach(sub => {
            mTotal += getMonthlyCost(sub.price, sub.cycle);
            yTotal += getYearlyCost(sub.price, sub.cycle);
        });

        this.dom.totalMonthly.textContent = `¥${Math.round(mTotal).toLocaleString()}`;
        this.dom.totalYearly.textContent = `¥${Math.round(yTotal).toLocaleString()}`;

        // 2. Render List
        this.dom.subList.innerHTML = '';
        subs.forEach(sub => {
            const el = document.createElement('div');
            el.className = 'sub-card';
            el.innerHTML = `
                <div class="sub-info">
                    <h3>${sub.name}</h3>
                    <div class="sub-meta">${sub.category} • 次回: ${new Date(sub.nextDate).toLocaleDateString()}</div>
                </div>
                <div class="sub-price">
                    <div class="price-val">¥${Number(sub.price).toLocaleString()}</div>
                    <div class="cycle-val">${this.getCycleLabel(sub.cycle)}</div>
                </div>
            `;
            el.addEventListener('click', () => this.openForm(sub));
            this.dom.subList.appendChild(el);
        });

        // 3. Render Upcoming
        // Filter sorting by nearest date
        const upcoming = subs
            .map(s => ({ ...s, dateObj: new Date(s.nextDate) }))
            .sort((a, b) => a.dateObj - b.dateObj)
            .slice(0, 5); // top 5

        this.dom.upcomingList.innerHTML = '';
        upcoming.forEach(sub => {
            const li = document.createElement('li');
            li.innerHTML = `
                <span>${sub.name}</span>
                <span class="date-highlight">${new Date(sub.nextDate).toLocaleDateString()}</span>
            `;
            this.dom.upcomingList.appendChild(li);
        });

        // 4. Render Chart
        this.renderChart(subs);
    },

    renderChart(subs) {
        if (this.chartInstance) {
            this.chartInstance.destroy();
        }

        const categories = {};
        subs.forEach(sub => {
            const cost = getMonthlyCost(sub.price, sub.cycle);
            categories[sub.category] = (categories[sub.category] || 0) + cost;
        });

        const ctx = this.dom.chartCanvas.getContext('2d');
        this.chartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: Object.keys(categories),
                datasets: [{
                    data: Object.values(categories),
                    backgroundColor: [
                        '#4A90E2', '#FF9F43', '#2ECC71', '#9B59B6', '#34495E', '#E74C3C'
                    ],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { position: 'right' }
                }
            }
        });
    },

    switchView(viewId) {
        // Update View
        this.dom.views.forEach(v => {
            v.classList.remove('active');
            if (v.id === viewId) v.classList.add('active');
        });

        // Update Nav
        this.dom.navItems.forEach(item => {
            item.classList.remove('active');
            if (item.dataset.target === viewId) item.classList.add('active');
        });

        // Hide Form if navigating away (except if we opened form specifically)
        if (viewId !== 'form-view') {
            this.dom.formView.classList.add('hidden');
        }
    },

    openForm(sub = null) {
        this.dom.formView.classList.remove('hidden');
        this.switchView('form-view');
        document.body.classList.add('form-open');

        if (sub) {
            // Edit Mode
            this.dom.formTitle.textContent = '編集';
            this.dom.deleteBtn.classList.remove('hidden');

            this.dom.editIdInput.value = sub.id;
            this.dom.nameInput.value = sub.name;
            this.dom.categoryInput.value = sub.category;
            this.dom.priceInput.value = sub.price;
            this.dom.cycleInput.value = sub.cycle;
            // Trigger calculation for monthly input
            const monthly = getMonthlyCost(sub.price, sub.cycle);
            this.dom.monthlyInput.value = Math.round(monthly);

            this.dom.startInput.value = sub.startDate;
            this.dom.trialEndInput.value = sub.trialEnd || '';
            this.dom.memoInput.value = sub.memo || '';
            this.dom.notifyInput.checked = sub.notify;
        } else {
            // Add Mode
            this.dom.formTitle.textContent = '新規登録';
            this.dom.deleteBtn.classList.add('hidden');
            this.dom.subForm.reset();
            this.dom.editIdInput.value = '';
            this.dom.monthlyInput.value = ''; // Reset monthly input

            // Set default date to today
            const today = new Date().toISOString().split('T')[0];
            this.dom.startInput.value = today;
        }
    },

    closeForm() {
        this.dom.formView.classList.add('hidden');
        this.switchView('dashboard-view');
        document.body.classList.remove('form-open');
    },

    handleSave(e) {
        e.preventDefault();

        const name = this.dom.nameInput.value;
        const price = this.dom.priceInput.value;
        const start = this.dom.startInput.value;

        if (!name || !price || !start) {
            alert('サービス名、金額、開始日は必須です');
            return;
        }

        const id = this.dom.editIdInput.value;
        const cycle = this.dom.cycleInput.value;
        const nextDate = calculateNextPayment(start, cycle).toISOString().split('T')[0]; // Simple recalc

        const newSub = {
            id: id || generateId(),
            name,
            category: this.dom.categoryInput.value,
            price,
            cycle,
            startDate: start,
            nextDate,
            trialEnd: this.dom.trialEndInput.value,
            memo: this.dom.memoInput.value,
            notify: this.dom.notifyInput.checked
        };

        if (id) {
            // Update
            const idx = this.data.subscriptions.findIndex(s => s.id === id);
            if (idx > -1) this.data.subscriptions[idx] = newSub;
        } else {
            // Add
            this.data.subscriptions.push(newSub);
        }

        saveData(this.data);
        this.closeForm();
        this.render();

        // Request notification permission on first save if enabled
        if (newSub.notify && Notification.permission !== "granted") {
            Notification.requestPermission();
        }
    },

    handleDelete() {
        const id = this.dom.editIdInput.value;
        if (!id) return;

        if (confirm('本当に削除しますか？')) {
            this.data.subscriptions = this.data.subscriptions.filter(s => s.id !== id);
            saveData(this.data);
            this.closeForm();
            this.render();
        }
    },

    getCycleLabel(cycle) {
        const map = { monthly: '月額', yearly: '年額', weekly: '週額' };
        return map[cycle] || cycle;
    },

    checkNotifications() {
        if (!('Notification' in window)) return;
        if (Notification.permission !== 'granted') return;

        const today = new Date().toISOString().split('T')[0];

        this.data.subscriptions.forEach(sub => {
            if (!sub.notify) return;

            // Allow simplified check: if nextDate is today
            if (sub.nextDate === today) {
                new Notification('支払い日のお知らせ', {
                    body: `${sub.name} の支払い日です (¥${sub.price})`,
                    icon: 'icon.png' // placeholder
                });
            }
        });
    }
};

// Initialize
app.init();
