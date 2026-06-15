const taskForm        = document.getElementById('taskForm');
const taskTitle       = document.getElementById('taskTitle');
const taskDescription = document.getElementById('taskDescription');
const taskPriority    = document.getElementById('taskPriority');
const taskDueDate     = document.getElementById('taskDueDate');
const tasksContainer  = document.getElementById('tasksContainer');
const totalCount      = document.getElementById('totalCount');
const pendingCount    = document.getElementById('pendingCount');
const completedCount  = document.getElementById('completedCount');
const searchInput     = document.getElementById('searchInput');
const filterButtons   = document.querySelectorAll('.filter-btn');
const toast           = document.getElementById('toast');
const taskSummary     = document.getElementById('taskSummary');
const clearFormBtn    = document.getElementById('clearFormBtn');

let tasks         = [];
let currentFilter = 'all';
let editTaskId    = null;

const STORAGE_KEY = 'taskManager.v3';
const DATE_FMT    = { year: 'numeric', month: 'short', day: 'numeric' };

/* ── Utilities ───────────────────────────── */
function todayISO() { return new Date().toISOString().split('T')[0]; }
function isToday(iso)  { return iso === todayISO(); }
function isOverdue(iso){ return iso < todayISO(); }

function formatDate(iso) {
  try {
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return iso;
    return d.toLocaleDateString(undefined, DATE_FMT);
  } catch { return iso; }
}

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove('show'), 2400);
}

function saveTasks()  { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
function loadTasks()  { const s = localStorage.getItem(STORAGE_KEY); tasks = s ? JSON.parse(s) : []; }

/* ── Render ──────────────────────────────── */
function createTaskCard(task) {
  const card = document.createElement('article');
  card.className = 'task-card';
  card.dataset.id = task.id;

  /* header */
  const hdr = document.createElement('div');
  hdr.className = 'task-card-header';

  const title = document.createElement('h3');
  title.textContent = task.title;

  const statusPill = document.createElement('span');
  statusPill.className = 'pill ' + (task.completed ? 'pill-completed' : 'pill-pending');
  statusPill.textContent = task.completed ? 'Completed' : 'Pending';

  hdr.append(title, statusPill);

  /* description */
  const desc = document.createElement('p');
  desc.className = 'task-desc';
  desc.textContent = task.description || 'No description added.';

  /* meta pills */
  const meta = document.createElement('div');
  meta.className = 'task-meta';

  const priPill = document.createElement('span');
  priPill.className = 'pill pill-' + task.priority.toLowerCase();
  priPill.textContent = task.priority + ' Priority';
  meta.appendChild(priPill);

  const duePill = document.createElement('span');
  duePill.className = 'pill pill-due';
  duePill.textContent = 'Due ' + formatDate(task.dueDate);
  meta.appendChild(duePill);

  if (!task.completed && isOverdue(task.dueDate)) {
    const p = document.createElement('span');
    p.className = 'pill pill-overdue';
    p.textContent = 'Overdue';
    meta.appendChild(p);
  } else if (!task.completed && isToday(task.dueDate)) {
    const p = document.createElement('span');
    p.className = 'pill pill-today';
    p.textContent = 'Due Today';
    meta.appendChild(p);
  }

  /* actions */
  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const completeBtn = document.createElement('button');
  completeBtn.className = 'action-btn complete-btn';
  completeBtn.textContent = task.completed ? 'Undo' : 'Complete';
  completeBtn.addEventListener('click', () => toggleComplete(task.id));

  const editBtn = document.createElement('button');
  editBtn.className = 'action-btn edit-btn';
  editBtn.textContent = 'Edit';
  editBtn.addEventListener('click', () => startEdit(task.id));

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'action-btn delete-btn';
  deleteBtn.textContent = 'Delete';
  deleteBtn.addEventListener('click', () => deleteTask(task.id));

  actions.append(completeBtn, editBtn, deleteBtn);
  card.append(hdr, desc, meta, actions);
  return card;
}

function renderTasks() {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = tasks
    .filter(t => {
      const matchFilter =
        currentFilter === 'all' ||
        (currentFilter === 'completed' &&  t.completed) ||
        (currentFilter === 'pending'   && !t.completed) ||
        (currentFilter === 'today'     && !t.completed && isToday(t.dueDate)) ||
        (currentFilter === 'overdue'   && !t.completed && isOverdue(t.dueDate));
      const blob = (t.title + ' ' + (t.description || '')).toLowerCase();
      return matchFilter && (!q || blob.includes(q));
    })
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      return ({ High: 0, Medium: 1, Low: 2 }[a.priority] ?? 1) - ({ High: 0, Medium: 1, Low: 2 }[b.priority] ?? 1);
    });

  tasksContainer.innerHTML = '';
  if (filtered.length === 0) {
    tasksContainer.appendChild(document.getElementById('emptyStateTpl').content.cloneNode(true));
  } else {
    filtered.forEach(t => tasksContainer.appendChild(createTaskCard(t)));
  }
  updateStats(filtered.length);
}

function updateStats(visible) {
  const total     = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const pending   = total - completed;
  totalCount.textContent     = total;
  pendingCount.textContent   = pending;
  completedCount.textContent = completed;
  taskSummary.textContent    = total === 0
    ? 'Add your first task to get started.'
    : `${visible} task${visible === 1 ? '' : 's'} shown${currentFilter !== 'all' ? ' · ' + currentFilter : ''}`;
}

/* ── Form ────────────────────────────────── */
function resetForm() {
  taskForm.reset();
  taskPriority.value = 'Medium';
  taskDueDate.value  = todayISO();
  taskTitle.classList.remove('error');
  taskDueDate.classList.remove('error');
  document.getElementById('titleError').textContent = '';
  document.getElementById('dateError').textContent  = '';
  editTaskId = null;
  document.getElementById('addTaskBtn').textContent = 'Add Task';
  document.querySelector('.section-title').textContent = 'Add Task';
}

function validate() {
  let ok = true;
  const t = taskTitle.value.trim();
  const d = taskDueDate.value;

  if (!t) {
    taskTitle.classList.add('error');
    document.getElementById('titleError').textContent = 'Please enter a title.';
    ok = false;
  } else {
    taskTitle.classList.remove('error');
    document.getElementById('titleError').textContent = '';
  }

  if (!d) {
    taskDueDate.classList.add('error');
    document.getElementById('dateError').textContent = 'Please select a due date.';
    ok = false;
  } else if (d < todayISO()) {
    taskDueDate.classList.add('error');
    document.getElementById('dateError').textContent = 'Due date cannot be in the past.';
    ok = false;
  } else {
    taskDueDate.classList.remove('error');
    document.getElementById('dateError').textContent = '';
  }
  return ok;
}

function submitForm(e) {
  e.preventDefault();
  if (!validate()) { showToast('Please fix the errors above.'); return; }

  const data = {
    title:       taskTitle.value.trim(),
    description: taskDescription.value.trim(),
    priority:    taskPriority.value,
    dueDate:     taskDueDate.value,
  };

  if (editTaskId) {
    tasks = tasks.map(t => t.id === editTaskId ? { ...t, ...data } : t);
    showToast('Task updated ✓');
  } else {
    tasks.unshift({
      id:        crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(),
      completed: false,
      createdAt: new Date().toISOString(),
      ...data,
    });
    showToast('Task added ✓');
  }

  saveTasks();
  renderTasks();
  resetForm();
}

/* ── Task actions ────────────────────────── */
function deleteTask(id) {
  const t = tasks.find(x => x.id === id);
  if (!t || !confirm(`Delete "${t.title}"? This cannot be undone.`)) return;
  tasks = tasks.filter(x => x.id !== id);
  saveTasks();
  renderTasks();
  showToast('Task deleted ✓');
}

function startEdit(id) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  taskTitle.value       = t.title;
  taskDescription.value = t.description;
  taskPriority.value    = t.priority;
  taskDueDate.value     = t.dueDate;
  editTaskId = id;
  document.getElementById('addTaskBtn').textContent = 'Update Task';
  document.querySelector('.section-title').textContent = 'Edit Task';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  taskTitle.focus();
}

function toggleComplete(id) {
  tasks = tasks.map(t => t.id === id ? { ...t, completed: !t.completed } : t);
  saveTasks();
  renderTasks();
  const t = tasks.find(x => x.id === id);
  showToast(t.completed ? 'Marked as complete ✓' : 'Marked as pending ✓');
}

function changeFilter(e) {
  const f = e.target.dataset.filter;
  if (!f) return;
  currentFilter = f;
  filterButtons.forEach(btn => {
    const active = btn.dataset.filter === f;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  renderTasks();
}

/* ── Init ────────────────────────────────── */
function init() {
  taskDueDate.min   = todayISO();
  taskDueDate.value = todayISO();

  loadTasks();
  renderTasks();

  taskForm.addEventListener('submit', submitForm);
  clearFormBtn.addEventListener('click', resetForm);
  searchInput.addEventListener('input', renderTasks);
  filterButtons.forEach(btn => btn.addEventListener('click', changeFilter));

  taskTitle.addEventListener('input', () => {
    if (taskTitle.value.trim()) {
      taskTitle.classList.remove('error');
      document.getElementById('titleError').textContent = '';
    }
  });

  taskDueDate.addEventListener('change', () => {
    taskDueDate.classList.remove('error');
    document.getElementById('dateError').textContent = '';
  });
}

init();