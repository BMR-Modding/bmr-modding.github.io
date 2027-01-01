// The browser and the Worker validate the same Map Editor clipboard format.
const required = ['kind', 'identifier', 'position', 'rotation', 'scale'];
const allowed = [...required, 'folder', 'enabled', 'styles'];
const record = value => value !== null && typeof value === 'object' &&
  Object.getPrototypeOf(value) === Object.prototype;
const text = (value, max) => typeof value === 'string' && value.length <= max &&
  !/[<>\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/u.test(value);
const key = value => text(value,128) && !!value.trim() &&
  !['__proto__','prototype','constructor'].includes(value) && !value.startsWith('$');
const vector = value => Array.isArray(value) && value.length === 3 &&
  value.every(n => Number.isFinite(n) && Number.isFinite(Math.fround(n)));

function style(value, depth = 0) {
  if (value === null || typeof value === 'boolean' || Number.isFinite(value)) return true;
  if (typeof value === 'string') return text(value,1024);
  if (depth >= 8) return false;
  if (Array.isArray(value)) return value.every(item => style(item,depth+1));
  return record(value) && Object.entries(value).every(([k,v]) => key(k) && style(v,depth+1));
}

function prop(value) {
  return record(value) && Object.keys(value).every(k => allowed.includes(k)) &&
    required.every(k => Object.hasOwn(value,k)) && value.kind === 'Prop' &&
    text(value.identifier,240) && !!value.identifier.trim() &&
    vector(value.position) && vector(value.rotation) && vector(value.scale) &&
    (value.folder == null || text(value.folder,128)) &&
    (value.enabled == null || typeof value.enabled === 'boolean') &&
    (value.styles == null || (record(value.styles) && style(value.styles)));
}

// Validate the depth and shape before serializing potentially nested user data.
export function validateBlueprint(blueprint) {
  if (!record(blueprint) || Object.keys(blueprint).length !== 2 ||
      blueprint.railroaderMapObjects !== 1 || !record(blueprint.objects)) return 400;
  const objects = Object.entries(blueprint.objects);
  if (!objects.length) return 400;
  if (objects.length > 200) return 413;
  if (!objects.every(([id,entry]) => key(id) && prop(entry))) return 400;
  return new TextEncoder().encode(JSON.stringify(blueprint)).length > 55000 ? 413 : 0;
}
