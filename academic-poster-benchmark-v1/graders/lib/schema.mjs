// A small JSON Schema validator, enough for the schemas in ../../schemas (draft 2020-12 subset):
// type, enum, const, required, properties, additionalProperties, items, minItems, maxItems, uniqueItems,
// minLength, maxLength, pattern, minimum, maximum, anyOf, oneOf, allOf, not, if/then/else, and $ref to
// "#/$defs/<name>" (or any JSON pointer inside the same file). Unknown keywords are ignored.
//
//   validate(schema, data) -> [{ path, message }]   (empty when valid)

const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v);
const sameType = (want, v) => { const t = typeOf(v); return want === t || (want === "number" && t === "integer"); };
const equal = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

function resolveRef(root, ref) {
  if (typeof ref !== "string" || !ref.startsWith("#")) throw new Error(`unsupported $ref: ${ref}`);
  let node = root;
  for (const part of ref.slice(1).split("/").filter(Boolean)) {
    node = node?.[part.replace(/~1/g, "/").replace(/~0/g, "~")];
    if (node === undefined) throw new Error(`$ref not found: ${ref}`);
  }
  return node;
}

function check(schema, data, path, root, errors) {
  if (schema === true || schema === undefined) return;
  if (schema === false) { errors.push({ path, message: "no value is allowed here" }); return; }
  if (schema.$ref) check(resolveRef(root, schema.$ref), data, path, root, errors);
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => sameType(t, data))) { errors.push({ path, message: `expected ${types.join(" or ")}, found ${typeOf(data)}` }); return; }
  }
  if (schema.const !== undefined && !equal(schema.const, data)) errors.push({ path, message: `must be ${JSON.stringify(schema.const)}, found ${JSON.stringify(data)}` });
  if (schema.enum && !schema.enum.some((e) => equal(e, data))) errors.push({ path, message: `${JSON.stringify(data)} is not one of: ${schema.enum.map((e) => JSON.stringify(e)).join(", ")}` });
  if (typeof data === "string") {
    if (schema.minLength !== undefined && [...data].length < schema.minLength) errors.push({ path, message: `shorter than ${schema.minLength} character(s)` });
    if (schema.maxLength !== undefined && [...data].length > schema.maxLength) errors.push({ path, message: `longer than ${schema.maxLength} characters` });
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, "u").test(data)) errors.push({ path, message: `${JSON.stringify(data)} does not match /${schema.pattern}/` });
  }
  if (typeof data === "number") {
    if (schema.minimum !== undefined && data < schema.minimum) errors.push({ path, message: `${data} is below the minimum ${schema.minimum}` });
    if (schema.maximum !== undefined && data > schema.maximum) errors.push({ path, message: `${data} is above the maximum ${schema.maximum}` });
  }
  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems) errors.push({ path, message: `needs at least ${schema.minItems} item(s), has ${data.length}` });
    if (schema.maxItems !== undefined && data.length > schema.maxItems) errors.push({ path, message: `allows at most ${schema.maxItems} item(s), has ${data.length}` });
    if (schema.uniqueItems) { const seen = new Set(); for (const x of data) { const k = JSON.stringify(x); if (seen.has(k)) errors.push({ path, message: `duplicate item ${k}` }); seen.add(k); } }
    if (schema.items !== undefined) data.forEach((x, i) => check(schema.items, x, `${path}[${i}]`, root, errors));
  }
  if (data !== null && typeof data === "object" && !Array.isArray(data)) {
    for (const key of schema.required || []) if (!(key in data)) errors.push({ path, message: `missing required property "${key}"` });
    const props = schema.properties || {};
    for (const [key, value] of Object.entries(data)) {
      const at = path ? `${path}.${key}` : key;
      if (key in props) check(props[key], value, at, root, errors);
      else if (schema.additionalProperties === false) errors.push({ path: at, message: `unknown property "${key}"` });
      else if (schema.additionalProperties && typeof schema.additionalProperties === "object") check(schema.additionalProperties, value, at, root, errors);
    }
  }
  const passes = (s) => { const e = []; check(s, data, path, root, e); return e; };
  if (schema.allOf) for (const s of schema.allOf) check(s, data, path, root, errors);
  if (schema.anyOf) {
    const tries = schema.anyOf.map(passes);
    if (!tries.some((e) => e.length === 0)) errors.push({ path, message: `matches none of the allowed forms (${tries.map((e) => e[0].message).join(" | ")})` });
  }
  if (schema.oneOf) {
    const tries = schema.oneOf.map(passes);
    const ok = tries.filter((e) => e.length === 0).length;
    if (ok !== 1) errors.push({ path, message: ok === 0 ? `matches none of the allowed forms (${tries.map((e) => e[0].message).join(" | ")})` : `matches ${ok} forms where exactly one is allowed` });
  }
  if (schema.not && passes(schema.not).length === 0) errors.push({ path, message: "matches a form that is not allowed" });
  if (schema.if) {
    if (passes(schema.if).length === 0) { if (schema.then) check(schema.then, data, path, root, errors); }
    else if (schema.else) check(schema.else, data, path, root, errors);
  }
}

export function validate(schema, data) {
  const errors = [];
  check(schema, data, "", schema, errors);
  return errors;
}
