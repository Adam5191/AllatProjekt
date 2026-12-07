const PAGE_SIZE = 20;
let activeSection = 'animals';
let currentPage = 1;
let totalRecords = 0;
let currentRecords = [];
let editingRecord = null;

const $ = (selector) => document.querySelector(selector);
const fields = {
  animal: [
    ['name', 'Állat neve', 'text', true],
    ['listingType', 'Hirdetés típusa', 'select', true, [['sale', 'Eladó'], ['sold', 'Elkelt']]],
    ['species', 'Faj', 'select', true, [['kutya', 'Kutya'], ['macska', 'Macska'], ['madar', 'Madár'], ['ragcsalo', 'Rágcsáló'], ['hullo', 'Hüllő'], ['egyeb', 'Egyéb']]],
    ['breed', 'Fajta', 'text'],
    ['gender', 'Nem', 'select', false, [['', 'Nincs megadva'], ['female', 'Nőstény'], ['male', 'Hím']]],
    ['birthMonth', 'Születési év és hónap', 'month', true], ['city', 'Település', 'text'],
    ['description', 'Leírás', 'textarea', false, null, true],
  ],
  user: [
    ['name', 'Teljes név', 'text', true], ['email', 'E-mail cím', 'email', true],
  ],
};

function showMessage(message, type = 'success') {
  const box = $('#message');
  box.textContent = message;
  box.className = `message ${type}`;
  box.hidden = false;
}

async function api(endpoint, options = {}) {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(endpoint, {
    ...options,
    credentials: 'same-origin',
    headers: { ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) {
    window.location.assign('/admin/login');
    throw new Error('A munkamenet lejárt, jelentkezz be újra.');
  }
  if (!response.ok) throw new Error(result.message || 'A művelet nem sikerült.');
  return result;
}

function textCell(text, className = '') {
  const cell = document.createElement('td');
  cell.textContent = text || '—';
  if (className) cell.className = className;
  return cell;
}

function makeButton(label, className, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `action-button ${className}`;
  button.textContent = label;
  button.addEventListener('click', handler);
  return button;
}

function animalRow(animal) {
  const row = document.createElement('tr');
  const name = document.createElement('td');
  const info = document.createElement('div');
  info.className = 'animal-info';
  if (animal.photos?.[0]) {
    const image = document.createElement('img');
    image.src = animal.photos[0].startsWith('http') ? animal.photos[0] : `/uploads/${animal.photos[0].split('/').pop()}`;
    image.alt = '';
    info.append(image);
  } else {
    const placeholder = document.createElement('span');
    placeholder.className = 'photo-placeholder';
    placeholder.textContent = '🐾';
    info.append(placeholder);
  }
  const details = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = animal.name || 'Névtelen';
  const subtitle = document.createElement('small');
  subtitle.className = 'subline';
  subtitle.textContent = `${animal.species || 'Faj nincs megadva'}${animal.breed ? ` · ${animal.breed}` : ''}`;
  details.append(title, subtitle);
  info.append(details);
  name.append(info);
  row.append(name);
  row.append(textCell(({ sale: 'Eladó', sold: 'Elkelt' })[animal.listingType] || animal.listingType));
  row.append(textCell(animal.city));
  const uploader = document.createElement('td');
  const uploaderName = document.createElement('strong');
  uploaderName.textContent = animal.uploaderName || 'Ismeretlen feladó';
  if (animal.uploaderEmail) {
    const uploaderEmail = document.createElement('small');
    uploaderEmail.className = 'subline';
    uploaderEmail.textContent = animal.uploaderEmail;
    uploader.append(uploaderName, uploaderEmail);
  } else {
    uploader.append(uploaderName);
  }
  row.append(uploader);
  row.append(textCell(Number(animal.price) === 0 ? 'Ingyenes' : `${Number(animal.price).toLocaleString('hu-HU')} Ft`));
  row.append(actionCell(animal, 'animal'));
  return row;
}

function userRow(user) {
  const row = document.createElement('tr');
  const name = document.createElement('td');
  const title = document.createElement('strong');
  title.textContent = user.name || 'Névtelen';
  name.append(title);
  row.append(name, textCell(user.email));
  const role = document.createElement('td');
  const badge = document.createElement('span');
  badge.className = `role-badge ${user.role === 'admin' ? 'is-admin' : ''}`;
  badge.textContent = user.role === 'admin' ? 'Admin' : 'Felhasználó';
  role.append(badge);
  row.append(role, actionCell(user, 'user'));
  return row;
}

function actionCell(record, type) {
  const cell = document.createElement('td');
  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.append(makeButton('Szerkesztés', 'edit', () => openEditor(type, record)));
  actions.append(makeButton('Törlés', 'delete', () => deleteRecord(type, record)));
  cell.append(actions);
  return cell;
}

async function loadRecords() {
  $('#loading').hidden = false;
  $('#table-container').hidden = true;
  $('#pagination').hidden = true;
  $('#message').hidden = true;
  try {
    const result = await api(`/api/admin/${activeSection}?page=${currentPage}&limit=${PAGE_SIZE}`);
    currentRecords = activeSection === 'animals' ? result.animals : result.users;
    totalRecords = result.total;
    $('#total-count').textContent = totalRecords.toLocaleString('hu-HU');
    renderTable();
  } catch (error) {
    showMessage(error.message, 'error');
  } finally {
    $('#loading').hidden = true;
  }
}

function renderTable() {
  const container = $('#table-container');
  container.replaceChildren();
  const table = document.createElement('table');
  table.className = 'admin-table';
  const headings = activeSection === 'animals'
    ? ['Állat', 'Hirdetés', 'Település', 'Feladó', 'Ár', 'Műveletek']
    : ['Név', 'E-mail', 'Szerepkör', 'Műveletek'];
  const thead = document.createElement('thead');
  const headingRow = document.createElement('tr');
  headings.forEach((heading) => {
    const cell = document.createElement('th');
    cell.textContent = heading;
    headingRow.append(cell);
  });
  thead.append(headingRow);
  const tbody = document.createElement('tbody');
  currentRecords.forEach((record) => tbody.append(activeSection === 'animals' ? animalRow(record) : userRow(record)));
  if (!currentRecords.length) {
    const row = document.createElement('tr');
    const cell = textCell(activeSection === 'animals' ? 'Nincs hirdetés.' : 'Nincs felhasználó.', 'empty-cell');
    cell.colSpan = headings.length;
    row.append(cell);
    tbody.append(row);
  }
  table.append(thead, tbody);
  container.append(table);
  container.hidden = false;
  $('#pagination').hidden = false;
  $('#page-label').textContent = totalRecords ? `${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, totalRecords)} / ${totalRecords}` : '0 találat';
  $('#previous-page').disabled = currentPage <= 1;
  $('#next-page').disabled = currentPage * PAGE_SIZE >= totalRecords;
}

async function deleteRecord(type, record) {
  const isAnimal = type === 'animal';
  const id = isAnimal ? record._id : record.id;
  const confirmed = window.confirm(isAnimal
    ? `Biztosan törlöd a(z) „${record.name}” hirdetést és a hozzá tartozó képeket?`
    : `Biztosan törlöd ${record.name} felhasználói fiókját és az összes hozzá tartozó hirdetést?`);
  if (!confirmed) return;
  try {
    const result = await api(`/api/admin/${isAnimal ? 'animals' : 'users'}/${id}`, { method: 'DELETE' });
    showMessage(result.message || 'A törlés sikerült.');
    if (currentRecords.length === 1 && currentPage > 1) currentPage -= 1;
    await loadRecords();
  } catch (error) {
    showMessage(error.message, 'error');
  }
}

function addEditorField(container, definition, value) {
  const [name, title, type, required = false, options = [], wide = false] = definition;
  const label = document.createElement('label');
  label.append(document.createTextNode(title));
  let input;
  if (type === 'select') {
    input = document.createElement('select');
    if (value && !options.some(([optionValue]) => optionValue === value)) {
      const currentOption = document.createElement('option');
      currentOption.value = value;
      currentOption.textContent = `${value} (korábbi egyedi érték)`;
      input.append(currentOption);
    }
    options.forEach(([optionValue, optionLabel]) => {
      const option = document.createElement('option');
      option.value = optionValue;
      option.textContent = optionLabel;
      input.append(option);
    });
  } else if (type === 'textarea') {
    input = document.createElement('textarea');
    input.rows = name === 'description' ? 4 : 3;
  } else {
    input = document.createElement('input');
    input.type = type;
  }
  input.name = name;
  input.value = value ?? '';
  if (required) input.required = true;
  if (wide) label.classList.add('wide');
  label.append(input);
  container.append(label);
}

function addPriceControl(container) {
  const control = document.createElement('div');
  control.className = 'price-editor wide';
  const title = document.createElement('span');
  title.className = 'editor-field-title';
  title.textContent = 'Ár';
  const row = document.createElement('div');
  row.className = 'price-control';

  const typeLabel = document.createElement('label');
  typeLabel.append(document.createTextNode('Ár típusa'));
  const typeSelect = document.createElement('select');
  typeSelect.name = 'priceType';
  [['paid', 'Fizetős'], ['free', 'Ingyenes']].forEach(([value, label]) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    typeSelect.append(option);
  });
  typeSelect.value = editingRecord.values.priceType;
  typeSelect.addEventListener('change', () => {
    Object.assign(editingRecord.values, Object.fromEntries(new FormData($('#editor-form')).entries()));
    editingRecord.values.priceType = typeSelect.value;
    const isFree = typeSelect.value === 'free';
    row.querySelector('.price-value input').disabled = isFree;
  });
  typeLabel.append(typeSelect);

  const priceLabel = document.createElement('label');
  priceLabel.className = 'price-value';
  priceLabel.append(document.createTextNode('Összeg (Ft)'));
  const priceInput = document.createElement('input');
  priceInput.type = 'number';
  priceInput.name = 'price';
  priceInput.min = '0';
  priceInput.value = editingRecord.values.price ?? 0;
  priceInput.disabled = editingRecord.values.priceType === 'free';
  priceLabel.append(priceInput);

  row.append(typeLabel, priceLabel);
  control.append(title, row);
  container.append(control);
}

function addPhotoEditor(container) {
  const section = document.createElement('section');
  section.className = 'photo-editor wide';
  const title = document.createElement('h3');
  title.textContent = 'Hirdetés képei';
  const hint = document.createElement('p');
  hint.className = 'muted';
  hint.textContent = 'Legfeljebb 5 kép lehet a hirdetéshez. A kép a Törlés gombra kattintva azonnal törlődik; új képeket is hozzáadhatsz.';
  const gallery = document.createElement('div');
  gallery.className = 'photo-gallery';
  const photos = editingRecord.record.photos || [];

  if (!photos.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'Ehhez a hirdetéshez még nincs kép.';
    gallery.append(empty);
  }
  photos.forEach((photo, index) => {
    const item = document.createElement('div');
    item.className = 'photo-editor-item';
    const image = document.createElement('img');
    image.src = photo.startsWith('http') ? photo : `/uploads/${photo.split('/').pop()}`;
    image.alt = `Hirdetés képe ${index + 1}`;
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'photo-delete-button';
    deleteButton.textContent = 'Törlés';
    deleteButton.setAttribute('aria-label', `Hirdetés képe ${index + 1} törlése`);
    deleteButton.addEventListener('click', () => deleteListingPhoto(photo, item, deleteButton));
    item.append(image, deleteButton);
    gallery.append(item);
  });

  const uploadLabel = document.createElement('label');
  uploadLabel.className = 'photo-upload photo-dropzone';
  uploadLabel.tabIndex = 0;
  uploadLabel.setAttribute('role', 'button');
  uploadLabel.setAttribute('aria-label', 'Új képek hozzáadása: húzd ide a képeket, vagy válassz fájlokat');
  const prompt = document.createElement('span');
  prompt.textContent = 'Húzd ide a képeket, vagy válassz a számítógépedről';
  const buttonText = document.createElement('span');
  buttonText.className = 'photo-upload-button';
  buttonText.textContent = '+ Képek kiválasztása';
  const selectedLabel = document.createElement('span');
  selectedLabel.className = 'photo-upload-selection muted';
  selectedLabel.setAttribute('aria-live', 'polite');
  const input = document.createElement('input');
  input.type = 'file';
  input.name = 'newPhotos';
  input.accept = 'image/*';
  input.multiple = true;
  input.addEventListener('change', () => updateAdminPhotoSelection(input, selectedLabel, false));
  uploadLabel.addEventListener('dragover', (event) => {
    event.preventDefault();
    uploadLabel.classList.add('is-dragging');
  });
  uploadLabel.addEventListener('dragleave', () => uploadLabel.classList.remove('is-dragging'));
  uploadLabel.addEventListener('drop', (event) => {
    event.preventDefault();
    uploadLabel.classList.remove('is-dragging');
    updateAdminPhotoSelection(input, selectedLabel, true, event.dataTransfer.files);
  });
  uploadLabel.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      input.click();
    }
  });
  uploadLabel.append(prompt, buttonText, input, selectedLabel);
  section.append(title, hint, gallery, uploadLabel);
  container.append(section);
}

function updateAdminPhotoSelection(input, feedback, appendDroppedFiles, droppedFiles = []) {
  const files = appendDroppedFiles ? [...input.files, ...droppedFiles] : [...input.files];
  const retainedCount = (editingRecord?.record.photos || []).length;
  if (retainedCount + files.length > 5) {
    feedback.textContent = 'Legfeljebb 5 kép lehet összesen a hirdetéshez.';
    feedback.classList.add('is-error');
    if (!appendDroppedFiles) input.value = '';
    return;
  }
  if (files.some((file) => !file.type.startsWith('image/') || file.size > 5 * 1024 * 1024)) {
    feedback.textContent = 'Csak képfájl tölthető fel, képenként legfeljebb 5 MB méretben.';
    feedback.classList.add('is-error');
    if (!appendDroppedFiles) input.value = '';
    return;
  }

  if (appendDroppedFiles) {
    const transfer = new DataTransfer();
    files.forEach((file) => transfer.items.add(file));
    input.files = transfer.files;
  }
  feedback.classList.remove('is-error');
  feedback.textContent = files.length ? `${files.length} új kép kiválasztva.` : 'Még nincs új kép kiválasztva.';
}

async function deleteListingPhoto(photo, item, button) {
  if (!editingRecord || editingRecord.type !== 'animal') return;
  if (!window.confirm('Biztosan törlöd ezt a képet? A művelet nem vonható vissza.')) return;

  const gallery = item.parentElement;
  button.disabled = true;
  button.textContent = 'Törlés…';
  try {
    const retainedPhotos = (editingRecord.record.photos || []).filter((currentPhoto) => currentPhoto !== photo);
    const photosForm = new FormData();
    photosForm.append('retainedPhotos', JSON.stringify(retainedPhotos));
    const id = editingRecord.record._id;
    const result = await api(`/api/admin/animals/${id}/photos`, { method: 'PATCH', body: photosForm });
    editingRecord.record.photos = result.animal.photos;
    item.remove();
    if (!gallery.querySelector('.photo-editor-item')) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'Ehhez a hirdetéshez még nincs kép.';
      gallery.append(empty);
    }
    await loadRecords();
    showMessage('A kép törlése sikerült.');
  } catch (error) {
    showMessage(error.message, 'error');
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      button.textContent = 'Törlés';
    }
  }
}

function openEditor(type, record) {
  const values = type === 'animal'
    ? { name: record.name || '', listingType: record.listingType || 'sale', species: record.species || '', breed: record.breed || '', gender: record.gender || '', birthMonth: record.birthMonth || '', city: record.city || '', priceType: record.priceType || 'paid', price: record.price ?? 0, description: record.description || '' }
    : { name: record.name || '', email: record.email || '' };
  editingRecord = { type, record, values };
  $('#editor-title').textContent = type === 'animal' ? 'Hirdetés szerkesztése' : 'Felhasználó szerkesztése';
  renderEditorFields();
  $('#editor-dialog').showModal();
}

function renderEditorFields() {
  const container = $('#editor-fields');
  container.replaceChildren();
  fields[editingRecord.type].forEach((definition) => {
    addEditorField(container, definition, editingRecord.values[definition[0]]);
    if (editingRecord.type === 'animal' && definition[0] === 'city') addPriceControl(container);
  });
  if (editingRecord.type === 'user') {
    const hint = document.createElement('p');
    hint.className = 'muted wide';
    hint.textContent = 'Az admin szerepkör csak adatbázis-hozzáféréssel módosítható.';
    container.append(hint);
  } else {
    addPhotoEditor(container);
  }
}

$('#editor-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!editingRecord) return;
  const formData = new FormData(event.currentTarget);
  const body = Object.fromEntries([...formData.entries()].filter(([name]) => name !== 'newPhotos'));
  if (editingRecord.type === 'animal' && body.priceType === 'free') body.price = 0;
  const isAnimal = editingRecord.type === 'animal';
  const id = isAnimal ? editingRecord.record._id : editingRecord.record.id;
  const submitButton = event.currentTarget.querySelector('[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = 'Mentés…';
  try {
    await api(`/api/admin/${isAnimal ? 'animals' : 'users'}/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
    if (isAnimal) {
      const selectedFiles = $('#editor-fields [name="newPhotos"]').files;
      if (selectedFiles.length) {
        const photosForm = new FormData();
        photosForm.append('retainedPhotos', JSON.stringify(editingRecord.record.photos || []));
        [...selectedFiles].forEach((file) => photosForm.append('photos', file));
        await api(`/api/admin/animals/${id}/photos`, { method: 'PATCH', body: photosForm });
      }
    }
    $('#editor-dialog').close();
    showMessage('A módosítások mentése sikerült.');
    await loadRecords();
  } catch (error) {
    showMessage(error.message, 'error');
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Változtatások mentése';
  }
});

$('#close-editor').addEventListener('click', () => $('#editor-dialog').close());
$('#cancel-editor').addEventListener('click', () => $('#editor-dialog').close());
$('#previous-page').addEventListener('click', () => { if (currentPage > 1) { currentPage -= 1; loadRecords(); } });
$('#next-page').addEventListener('click', () => { if (currentPage * PAGE_SIZE < totalRecords) { currentPage += 1; loadRecords(); } });
document.querySelectorAll('.nav-tab').forEach((button) => button.addEventListener('click', () => {
  if (activeSection === button.dataset.section) return;
  activeSection = button.dataset.section;
  currentPage = 1;
  document.querySelectorAll('.nav-tab').forEach((tab) => tab.classList.toggle('is-active', tab === button));
  $('#section-title').textContent = activeSection === 'animals' ? 'Hirdetések' : 'Felhasználók';
  loadRecords();
}));
loadRecords();
