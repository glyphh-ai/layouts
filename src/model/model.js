// Coordinates are integer logical pixels. Only the workspace origin is global.
export function text(value) {
  if (typeof value !== 'string' || !value.trim() || value.includes('\0')) {
    throw new TypeError('Expected nonempty text without NUL');
  }
  return value;
}

export function nameKey(name) {
  return text(name).trim().normalize('NFC').toLowerCase();
}

function rectangle(r, minimum) {
  for (const field of ['x', 'y', 'width', 'height']) {
    const lower = ['x', 'y'].includes(field) ? minimum : 1;
    if (!Number.isInteger(r[field]) || r[field] < lower || r[field] > 2147483647) {
      throw new RangeError('Invalid rectangle field: ' + field);
    }
  }
}

// The reference is a single local target, never a shell command or a second config key.
function applicationReference(platform, ref) {
  text(ref);
  if (platform === 'darwin') {
    if (/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*$/.test(ref)) return;
    const parts = ref.split('/');
    if (parts.shift() === '' && /^.+\.app$/i.test(parts.at(-1))
        && parts.every(part => part && part !== '.' && part !== '..' && !/[\r\n]/.test(part))) return;
  }
  if (platform === 'win32') {
    const path = ref.replaceAll('/', '\\');
    if (/^[a-z]:\\(?:[^<>:"|?*\\\x00-\x1f]+\\)*[^<>:"|?*\\\x00-\x1f]+\.exe$/i.test(path)
        && !/[. ]\\/.test(path)) return;
  }
  throw new TypeError('Invalid local app_ref for ' + platform);
}

function destination(value) {
  if (!['https:', 'http:'].includes(new URL(text(value)).protocol)) {
    throw new TypeError('Expected HTTP or HTTPS URL');
  }
}

function tabMode(value) {
  if (!['current', 'new'].includes(value)) throw new TypeError('Invalid tab_mode');
}

// Key definitions are selected by the pair (kind, config_version).
const definitions = {
  app: { 1: {} },
  browser: { 1: {
    url: { required: true, check: destination },
    tab_mode: { required: true, check: tabMode },
  } },
  terminal: { 1: { start_command: { required: false, check: text } } },
};

const panelFields = new Set(['id', 'x', 'y', 'width', 'height', 'kind', 'app_ref', 'config_version', 'config']);

function assignment(panel, platform) {
  text(panel.id);
  const { kind, config_version: version, config } = panel;
  if (Object.keys(panel).some(key => !panelFields.has(key))) throw new TypeError('Unknown panel field');
  if (!Object.hasOwn(definitions, text(kind))) throw new TypeError('Unknown panel kind');
  if (!Number.isInteger(version) || !Object.hasOwn(definitions[kind], version)) {
    throw new TypeError('Unsupported config_version for ' + kind);
  }
  if (kind === 'terminal') {
    if (panel.app_ref != null) throw new TypeError('Terminal uses the default application');
  } else {
    applicationReference(platform, panel.app_ref);
  }
  if (!config || Object.getPrototypeOf(config) !== Object.prototype) {
    throw new TypeError('Expected plain config object');
  }
  const fields = definitions[kind][version];
  for (const key of Reflect.ownKeys(config)) {
    const descriptor = Object.getOwnPropertyDescriptor(config, key);
    if (!Object.hasOwn(fields, key) || !descriptor.enumerable || !('value' in descriptor)) {
      throw new TypeError('Unexpected configuration field for ' + kind);
    }
  }
  for (const [key, field] of Object.entries(fields)) {
    if (Object.hasOwn(config, key)) field.check(config[key]);
    else if (field.required) throw new TypeError('Missing ' + key);
  }
}

export function validate(workspace) {
  for (const field of ['id', 'name', 'display_id', 'platform', 'mode']) text(workspace[field]);
  rectangle(workspace, -2147483648);
  const { gap, panels } = workspace;
  if (!Number.isInteger(gap) || gap < 1 || gap > 2147483647) throw new RangeError('Invalid gap');
  if (!Array.isArray(panels) || !panels.length) throw new TypeError('Expected assigned panels');

  for (const [i, a] of panels.entries()) {
    assignment(a, workspace.platform);
    rectangle(a, 0);
    if (a.x + a.width > workspace.width || a.y + a.height > workspace.height) {
      throw new RangeError('Outside workspace: ' + a.id);
    }
    for (let j = 0; j < i; j++) {
      const b = panels[j];
      if (a.x + a.width + gap <= b.x || b.x + b.width + gap <= a.x ||
          a.y + a.height + gap <= b.y || b.y + b.height + gap <= a.y) continue;
      throw new RangeError('Insufficient gap between ' + a.id + ' and ' + b.id);
    }
  }
}

// A completed move can reposition several panels atomically, including a swap.
// Discarding a preview does not alter the source or touch SQLite.
export function reposition(workspace, moves) {
  const next = structuredClone(workspace);
  for (const { id, x, y } of moves) {
    const panel = next.panels.find(item => item.id === id);
    if (!panel) throw new Error('Unknown panel: ' + id);
    Object.assign(panel, { x, y });
  }
  validate(next);
  return next;
}
