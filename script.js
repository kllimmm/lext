
/* 
 * LEXT - Minimal Daily Planner (Kuroko/Shadow Theme)
 * Modularized Architecture for Feature Expansion
 */

// ==========================================
// AUDIO SYSTEM (Kuroko Style)
// ==========================================
const AudioManager = {
    muted: JSON.parse(localStorage.getItem('lext_muted')) || false,
    ctx: new (window.AudioContext || window.webkitAudioContext)(),
    
    playTone(type) {
        if (this.muted) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        const now = this.ctx.currentTime;
        
        if (type === 'complete') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(800, now);
            osc.frequency.exponentialRampToValueAtTime(1200, now + 0.1);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
            osc.start(now);
            osc.stop(now + 0.15);
        } else if (type === 'add') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(150, now);
            osc.frequency.exponentialRampToValueAtTime(50, now + 0.1);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.linearRampToValueAtTime(0, now + 0.1);
            osc.start(now);
            osc.stop(now + 0.1);
        } else if (type === 'click') {
            // Subtle click
            osc.type = 'sine';
            osc.frequency.setValueAtTime(800, now);
            gain.gain.setValueAtTime(0.05, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
            osc.start(now);
            osc.stop(now + 0.03);
        } else if (type === 'buzzer') {
            // "Buzzer Beater" Alert (Low rasping sound)
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(100, now);
            osc.frequency.linearRampToValueAtTime(150, now + 0.5);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
            osc.start(now);
            osc.stop(now + 0.6);
        }
        },
    toggleMute() {
        this.muted = !this.muted;
        localStorage.setItem('lext_muted', this.muted);
        return this.muted;
    }
};

// ==========================================
// DATA MANAGER (Storage & Backup)
// ==========================================
const DataManager = {
    getTasks: () => JSON.parse(localStorage.getItem('tasks')) || [],
    saveTasks: (tasks) => localStorage.setItem('tasks', JSON.stringify(tasks)),
    getCategories: () => JSON.parse(localStorage.getItem('categories')) || [
        { id: 'schedule', name: 'Daily Schedule', icon: '📝', color: '#4fc3f7', archived: false },
        { id: 'pending', name: 'Pending Activities', icon: '💼', color: '#e53935', archived: false },
        { id: 'nap', name: 'Nap Time', icon: '🛌', color: '#2c3e50', archived: false }
    ],
    saveCategories: (cats) => localStorage.setItem('categories', JSON.stringify(cats)),

    exportData() {
        const data = { tasks: this.getTasks(), categories: this.getCategories(), theme: localStorage.getItem('theme'), version: '2.0' };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `lext_backup_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    },

    importData(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = JSON.parse(e.target.result);
                    if (data.tasks) localStorage.setItem('tasks', JSON.stringify(data.tasks));
                    if (data.categories) localStorage.setItem('categories', JSON.stringify(data.categories));
                    resolve(true);
                } catch (err) { reject(err); }
            };
            reader.readAsText(file);
        });
    }
};

// ==========================================
// TASK MANAGER (Logic)
// ==========================================
const TaskManager = {
    tasks: [],
    categories: [],

    init() {
        this.tasks = DataManager.getTasks();
        this.categories = DataManager.getCategories();
        this.archiveOldTasks();
    },

    save() {
        DataManager.saveTasks(this.tasks);
        DataManager.saveCategories(this.categories);
        App.render();
    },

    add(taskData) {
        const newTask = { id: Date.now(), ...taskData, completed: false, archived: false, createdAt: new Date().toISOString() };
        this.tasks.push(newTask);
        AudioManager.playTone('add');
        this.save();
    },

    edit(id, updates) {
        this.tasks = this.tasks.map(t => t.id === id ? { ...t, ...updates } : t);
        this.save();
    },

    delete(id) {
        UI.showConfirm('Delete Task', 'Permanently remove this task from history?', () => {
            this.tasks = this.tasks.filter(t => t.id !== id);
            this.save();
        });
    },

    archiveTask(id) {
        const task = this.tasks.find(t => t.id === id);
        if (task) {
            task.archived = true;
            if (!task.completed) task.completedDate = new Date().toISOString().split('T')[0];
            this.save();
        }
    },

    toggle(id) {
        const task = this.tasks.find(t => t.id === id);
        if (!task) return;

        const isCompleting = !task.completed;
        
        if (isCompleting) {
            // Vanishing Drive Animation
            const el = document.querySelector(`.task-item[data-id="${id}"]`);
            if (el) el.classList.add('vanishing');
            
            setTimeout(() => {
                this.finalizeToggle(task, true);
            }, 600);
        } else {
            this.finalizeToggle(task, false);
        }
    },

    finalizeToggle(task, isCompleting) {
        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const dateStr = now.toISOString().split('T')[0];

        if (isCompleting && task.repeat) this.spawnRecurringInstance(task);

        task.completed = isCompleting;
        task.completedDate = isCompleting ? dateStr : null;
        task.completedAtTime = isCompleting ? timeStr : null;

        if (isCompleting) AudioManager.playTone('complete');
        this.save();
    },

    spawnRecurringInstance(originalTask) {
        const nextDate = new Date(originalTask.date);
        if (originalTask.repeat === 'daily') nextDate.setDate(nextDate.getDate() + 1);
        else if (originalTask.repeat === 'weekly') nextDate.setDate(nextDate.getDate() + 7);
        const nextDateStr = nextDate.toISOString().split('T')[0];
        if (!this.tasks.some(t => t.text === originalTask.text && t.date === nextDateStr && !t.archived)) {
            this.tasks.push({ ...originalTask, id: Date.now() + 1, date: nextDateStr, completed: false, archived: false });
        }
    },

    archiveOldTasks() {
        const today = new Date().toISOString().split('T')[0];
        let modified = false;
        this.tasks.forEach(t => {
            if (t.completed && t.date < today && !t.archived) { t.archived = true; modified = true; }
        });
        if (modified) this.save();
    },

    addCategory(name, icon, color) {
        const id = name.toLowerCase().replace(/[^a-z0-9]/g, '-') || 'list-' + Date.now();
        if (this.categories.some(c => c.id === id)) return;
        this.categories.push({ id, name, icon, color, archived: false });
        this.save();
    },

    archiveCategory(id) {
        UI.showConfirm('Bench List?', 'Archive this team list and move all tasks to history?', () => {
            const cat = this.categories.find(c => c.id === id);
            if (cat) {
                cat.archived = true;
                this.tasks.forEach(t => { if (t.category === id) t.archived = true; });
            }
            this.save();
        });
    }
};

// ==========================================
// STATS MANAGER (Observation)
// ==========================================
const StatsManager = {
    calculate() {
        const tasks = TaskManager.tasks;
        const totalCompleted = tasks.filter(t => t.completed).length;
        const totalCreated = tasks.length;
        const rate = totalCreated ? Math.round((totalCompleted / totalCreated) * 100) : 0;
        const days = {};
        tasks.filter(t => t.completed).forEach(t => {
            const d = new Date(t.date).toLocaleDateString('en-US', { weekday: 'short' });
            days[d] = (days[d] || 0) + 1;
        });
        const bestDay = Object.keys(days).reduce((a, b) => (days[a] || 0) > (days[b] || 0) ? a : b, '-');
        const hours = new Array(24).fill(0);
        tasks.filter(t => t.completed && t.time).forEach(t => {
            const h = parseInt(t.time.split(':')[0]);
            if (!isNaN(h)) hours[h]++;
        });
        return { rate, totalCompleted, bestDay, hours };
    },

    render() {
        const stats = this.calculate();
        document.getElementById('stat-completion-rate').textContent = `${stats.rate}%`;
        document.getElementById('stat-total-completed').textContent = stats.totalCompleted;
        document.getElementById('stat-best-day').textContent = stats.bestDay;
        const chart = document.getElementById('zone-chart');
        chart.innerHTML = '';
        const max = Math.max(...stats.hours, 1);
        stats.hours.forEach((count, i) => {
            let label = (i === 0) ? "12A" : (i < 12) ? i + "A" : (i === 12) ? "12P" : (i - 12) + "P";
            const bar = document.createElement('div');
            bar.className = `zone-bar ${count === max && count > 0 ? 'peak' : ''}`;
            bar.style.height = `${(count / max) * 100}%`;
            bar.setAttribute('data-label', label);
            chart.appendChild(bar);
        });
    }
};

// ==========================================
// UI MANAGER
// ==========================================
const UI = {
    confirmCallback: null,

    init() {
        this.setupEventListeners();
        this.renderTheme();
        document.getElementById('mute-sounds').checked = AudioManager.muted;
    },

    showConfirm(title, message, callback) {
        document.getElementById('confirm-title').textContent = title;
        document.getElementById('confirm-message').textContent = message;
        document.getElementById('confirm-modal').classList.add('active');
        this.confirmCallback = callback;
    },

    setupEventListeners() {
        const openModal = (id) => document.getElementById(id).classList.add('active');
        const closeModal = (id) => document.getElementById(id).classList.remove('active');

        document.getElementById('confirm-yes').onclick = () => { if (this.confirmCallback) this.confirmCallback(); closeModal('confirm-modal'); };
        document.getElementById('confirm-no').onclick = () => closeModal('confirm-modal');

        document.getElementById('fab-main').onclick = () => openModal('choice-modal');
        document.getElementById('close-choice-btn').onclick = () => closeModal('choice-modal');
        
        document.getElementById('choice-add-task').onclick = () => {
            closeModal('choice-modal'); document.getElementById('task-form').reset();
            document.getElementById('task-id').value = '';
            document.getElementById('task-date').value = new Date().toISOString().split('T')[0];
            openModal('task-modal');
        };

        document.getElementById('choice-add-category').onclick = () => { closeModal('choice-modal'); document.getElementById('category-form').reset(); openModal('category-modal'); };
        document.getElementById('settings-toggle').onclick = () => openModal('settings-modal');
        document.getElementById('close-settings-btn').onclick = () => closeModal('settings-modal');

        document.getElementById('task-form').onsubmit = (e) => {
            e.preventDefault();
            const data = {
                text: document.getElementById('task-text').value,
                notes: document.getElementById('task-notes').value,
                date: document.getElementById('task-date').value,
                time: document.getElementById('task-time').value,
                category: document.getElementById('task-category').value,
                repeat: document.getElementById('task-repeat').value || null,
                priority: document.getElementById('task-priority').checked
            };
            const id = document.getElementById('task-id').value;
            if (id) TaskManager.edit(parseInt(id), data); else TaskManager.add(data);
            closeModal('task-modal');
        };

        document.getElementById('category-form').onsubmit = (e) => {
            e.preventDefault();
            const name = document.getElementById('category-name').value;
            const customEmoji = document.getElementById('category-emoji-input').value.trim();
            const finalIcon = customEmoji || document.getElementById('category-icon').value;
            TaskManager.addCategory(name, finalIcon, document.getElementById('category-color').value);
            closeModal('category-modal');
            document.getElementById('category-emoji-input').value = '';
            window.switchTab('categories');
        };

        document.getElementById('close-task-btn').onclick = () => closeModal('task-modal');
        document.getElementById('close-category-btn').onclick = () => closeModal('category-modal');

        document.getElementById('theme-toggle').onclick = () => {
            const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', next);
            localStorage.setItem('theme', next);
            AudioManager.playTone('click');
        };

        document.getElementById('phantom-toggle').onclick = () => {
            if (document.body.classList.toggle('phantom-mode')) window.switchTab('today');
            AudioManager.playTone('click');
        };

        document.getElementById('phantom-exit-btn').onclick = () => { document.body.classList.remove('phantom-mode'); AudioManager.playTone('click'); };

        const searchToggle = document.getElementById('search-toggle'), searchBar = document.getElementById('search-bar-container'), searchInput = document.getElementById('search-input');
        searchToggle.onclick = () => {
            if (searchBar.style.display === 'none') { searchBar.style.display = 'flex'; searchInput.focus(); window.switchTab('search'); }
            else { searchBar.style.display = 'none'; searchInput.value = ''; window.switchTab('today'); }
        };
        document.getElementById('close-search').onclick = () => { searchBar.style.display = 'none'; searchInput.value = ''; window.switchTab('today'); };
        searchInput.oninput = (e) => {
            const q = e.target.value.toLowerCase(), list = document.getElementById('list-search-results');
            list.innerHTML = '';
            TaskManager.tasks.filter(t => t.text.toLowerCase().includes(q)).forEach(t => list.appendChild(UI.renderTaskItem(t)));
        };

        document.getElementById('mute-sounds').onchange = () => AudioManager.toggleMute();
        document.getElementById('btn-backup').onclick = () => DataManager.exportData();
        document.getElementById('btn-restore').onclick = () => document.getElementById('file-restore').click();
        document.getElementById('file-restore').onchange = (e) => { if (e.target.files[0]) DataManager.importData(e.target.files[0]).then(() => location.reload()); };

        document.querySelectorAll('.icon-btn').forEach(b => b.onclick = () => {
            document.querySelectorAll('.icon-btn').forEach(x => x.classList.remove('selected'));
            b.classList.add('selected'); document.getElementById('category-icon').value = b.dataset.icon; document.getElementById('category-emoji-input').value = '';
        });
        document.getElementById('category-emoji-input').oninput = (e) => { if (e.target.value.trim()) document.querySelectorAll('.icon-btn').forEach(x => x.classList.remove('selected')); };
        document.querySelectorAll('.color-btn').forEach(b => b.onclick = () => {
            document.querySelectorAll('.color-btn').forEach(x => x.classList.remove('selected'));
            b.classList.add('selected'); document.getElementById('category-color').value = b.dataset.color;
        });
    },

    renderTheme() { const saved = localStorage.getItem('theme'); if (saved) document.documentElement.setAttribute('data-theme', saved); },

    renderCategories() {
        const container = document.getElementById('categories-container'), select = document.getElementById('task-category');
        container.innerHTML = ''; select.innerHTML = '';
        TaskManager.categories.filter(c => !c.archived).forEach(cat => {
            const section = document.createElement('section');
            section.className = 'card';
            section.innerHTML = `<div class="archive-header"><h2 style="color: ${cat.color}">${cat.icon} ${cat.name}</h2><button class="btn-text" onclick="TaskManager.archiveCategory('${cat.id}')">✕</button></div><div class="task-list" id="list-${cat.id}"></div>`;
            container.appendChild(section);
            const opt = document.createElement('option'); opt.value = cat.id; opt.textContent = `${cat.icon} ${cat.name}`; select.appendChild(opt);
        });
    },

    renderTaskItem(task) {
        const cat = TaskManager.categories.find(c => c.id === task.category) || { color: '#000', name: '?', icon: '?' };
        const isPast = task.date < new Date().toISOString().split('T')[0] && !task.completed && !task.archived;
        const div = document.createElement('div');
        div.className = `task-item ${task.completed ? 'completed' : ''} ${task.priority ? 'priority' : ''}`;
        div.setAttribute('data-id', task.id);
        const safeNotes = task.notes ? task.notes.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/(https?:\/\/[^\s]+)/g, url => `<a href="${url}" target="_blank">${url}</a>`) : '';
        div.innerHTML = `
            <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} onchange="TaskManager.toggle(${task.id})">
            <div class="task-content">
                <div class="task-title">${task.priority ? '<span style="color:var(--accent-red); margin-right:5px;">⭐</span>' : ''}${task.text} ${task.repeat ? `<span class="task-repeat-badge">🔄 ${task.repeat}</span>` : ''}</div>
                ${task.notes ? `<div class="task-notes">${safeNotes}</div>` : ''}
                <div class="task-meta">
                    ${task.archived ? `<span style="font-size:0.7rem; opacity:0.6; margin-right:8px;">[${cat.icon} ${cat.name}]</span>` : ''}
                    <span class="color-dot" style="background: ${cat.color}"></span>
                    <span class="task-time">${task.time || ''} ${task.date}</span>
                    ${task.completed && task.completedAtTime ? `<span class="completed-at">✓ ${task.completedAtTime}</span>` : ''}
                    ${isPast ? '<span class="buzzer-beater">BUZZER BEATER!</span>' : ''}
                </div>
            </div>
            <div class="task-actions">
                ${!task.archived ? `<button class="btn-icon" onclick="UI.openEdit(${task.id})">✎</button>` : ''}
                <button class="btn-icon" onclick="TaskManager.${task.archived ? 'delete' : 'archiveTask'}(${task.id})">✕</button>
            </div>`;
        return div;
    },

    openEdit(id) {
        const t = TaskManager.tasks.find(x => x.id === id); if (!t) return;
        const f = document.getElementById('task-form');
        document.getElementById('task-id').value = t.id; document.getElementById('task-text').value = t.text;
        document.getElementById('task-notes').value = t.notes || ''; document.getElementById('task-date').value = t.date;
        document.getElementById('task-time').value = t.time || ''; document.getElementById('task-category').value = t.category;
        document.getElementById('task-repeat').value = t.repeat || ''; document.getElementById('task-priority').checked = t.priority;
        document.getElementById('task-modal').classList.add('active');
    }
};

// ==========================================
// APP CONTROLLER
// ==========================================
const App = {
    init() { 
        TaskManager.init(); 
        UI.init(); 
        this.render(); 
        this.updateTime(); 
        
        // Shadow Watcher (Notification Loop)
        setInterval(() => this.checkNotifications(), 60000);
        this.checkNotifications(); // Run once on start
    },

    checkNotifications() {
        if (!("Notification" in window) || Notification.permission !== "granted") return;

        const now = new Date();
        const currentTime = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
        const today = now.toISOString().split('T')[0];

        TaskManager.tasks.forEach(task => {
            if (!task.completed && !task.archived && task.date === today && task.time === currentTime && !task.notified) {
                // Trigger Seirin Buzzer
                AudioManager.playTone('buzzer');
                
                // Show Notification
                new Notification(`🏀 Shadow Task: ${task.text}`, {
                    body: `It's time for your play! (Seirin #11)`,
                    icon: './icons/icon-192.png'
                });

                task.notified = true;
                TaskManager.save();
            }
        });
    },

    render() {
        UI.renderCategories();
        const today = new Date().toISOString().split('T')[0];
        document.querySelectorAll('.task-list').forEach(l => l.innerHTML = '');
        const active = TaskManager.tasks.filter(t => !t.archived).sort((a, b) => {
            if (a.priority !== b.priority) return a.priority ? -1 : 1;
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            return (a.time || '23:59').localeCompare(b.time || '23:59');
        });
        active.forEach(task => { const el = UI.renderTaskItem(task), list = document.getElementById(`list-${task.category}`); if (list) list.appendChild(el); });
        const nextCont = document.getElementById('next-task-container'), nextTask = active.find(t => !t.completed && t.date === today);
        if (nextTask) nextCont.appendChild(UI.renderTaskItem(nextTask));
        else nextCont.innerHTML = '<p style="text-align:center;color:var(--text-secondary);padding:20px;">No immediate shadow.</p>';
        const archive = TaskManager.tasks.filter(t => t.archived).sort((a, b) => new Date(b.completedDate) - new Date(a.completedDate)), archiveList = document.getElementById('list-completed');
        let lastDate = "";
        archive.forEach(task => {
            if (task.completedDate !== lastDate) { const h = document.createElement('div'); h.className = 'archive-date-header'; h.textContent = task.completedDate; archiveList.appendChild(h); lastDate = task.completedDate; }
            archiveList.appendChild(UI.renderTaskItem(task));
        });
        const todaysTasks = active.filter(t => t.date === today), completed = todaysTasks.filter(t => t.completed).length, total = todaysTasks.length, pct = total ? Math.round((completed/total)*100) : 0;
        const bar = document.getElementById('progress-bar');
        bar.style.width = `${pct}%`; 
        document.getElementById('progress-text').textContent = `${pct}% completed`;
        
        // The Zone Effect
        if (pct >= 80 && total >= 3) bar.classList.add('in-the-zone');
        else bar.classList.remove('in-the-zone');

        // Seirin Rank Logic
        const totalCompleted = TaskManager.tasks.filter(t => t.completed).length;
        let rank = "Bench Player 🪑";
        if (totalCompleted >= 15) rank = "Phantom Sixth Man 👻";
        else if (totalCompleted >= 7) rank = "Seirin Starter 🏀";
        else if (totalCompleted >= 3) rank = "Substitute 👟";
        
        document.getElementById('streak-count').textContent = totalCompleted;
        document.getElementById('streak-rank').textContent = rank;

        StatsManager.render();
    },
    updateTime() {
        const d = new Date(), h = d.getHours();
        document.getElementById('current-date').textContent = d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
        let g = (h < 12) ? "Good Morning" : (h < 18) ? "Good Afternoon" : "Good Evening";
        document.getElementById('dynamic-greeting').textContent = `${g}, Alexis Lachica`;
    }
};

window.TaskManager = TaskManager; window.UI = UI;
window.clearCompleted = () => { UI.showConfirm('Clear Archive', 'Are you sure you want to clear all history?', () => { TaskManager.tasks = TaskManager.tasks.filter(t => !t.archived); TaskManager.save(); }); };
window.switchTab = (tab) => {
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const btn = Array.from(document.querySelectorAll('.nav-item')).find(b => b.getAttribute('onclick').includes(tab));
    if(btn) btn.classList.add('active');
    document.getElementById(`view-${tab}`).classList.add('active');
    AudioManager.playTone('click');
};
App.init();
