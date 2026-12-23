// Minimal JSON Schema validator: the subset of draft 2020-12 that schemas/result.schema.json uses.
// Supported: type (string or list), const, enum, required, properties, additionalProperties (boolean or
// schema), items, pattern, minLength, minimum, maximum, format "date-time", $ref to "#/$defs/<name>".
// Any other keyword makes validation throw, so that a schema change cannot be silently ignored.

const KNOWN = new Set([
  "$schema", "$id", "$defs", "$ref", "title", "description", "type", "const", "enum", "required", "properties",
  "additionalProperties", "items", "pattern", "minLength", "minimum", "maximum", "format",
]);

function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  return typeof v; // string, boolean, object
}

function typeMatches(v, t) {
  const actual = typeOf(v);
  return actual === t || (t === "number" && actual === "integer");
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

function check(value, schema, root, path, errors) {
  for (const k of Object.keys(schema)) {
    if (!KNOWN.has(k)) throw new Error(`jsonschema.mjs: unsupported keyword "${k}" at ${path || "/"}`);
  }
  if (schema.$ref) {
    const m = /^#\/\$defs\/([A-Za-z0-9_]+)$/.exec(schema.$ref);
    if (!m || !root.$defs || !root.$defs[m[1]]) throw new Error(`jsonschema.mjs: cannot resolve ${schema.$ref}`);
    check(value, root.$defs[m[1]], root, path, errors);
  }
  if ("const" in schema && value !== schema.const) {
    errors.push(`${path || "/"}: must equal ${JSON.stringify(schema.const)}`);
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${path || "/"}: ${JSON.stringify(value)} is not one of the allowed values`);
  }
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => typeMatches(value, t))) {
      errors.push(`${path || "/"}: type ${typeOf(value)}, expected ${types.join(" or ")}`);
      return;
    }
  }
  if (typeof value === "string") {
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${path || "/"}: does not match ${schema.pattern}`);
    }
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${path || "/"}: shorter than ${schema.minLength}`);
    }
    if (schema.format === "date-time" && (!ISO.test(value) || Number.isNaN(Date.parse(value)))) {
      errors.push(`${path || "/"}: not an RFC 3339 date-time`);
    }
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path || "/"}: below ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path || "/"}: above ${schema.maximum}`);
  }
  if (Array.isArray(value) && schema.items) {
    value.forEach((v, i) => check(v, schema.items, root, `${path}/${i}`, errors));
  }
  if (typeOf(value) === "object") {
    for (const r of schema.required || []) {
      if (!(r in value)) errors.push(`${path || "/"}: missing required property "${r}"`);
    }
    const props = schema.properties || {};
    for (const [k, v] of Object.entries(value)) {
      if (k in props) check(v, props[k], root, `${path}/${k}`, errors);
      else if (schema.additionalProperties === false) errors.push(`${path || "/"}: unknown property "${k}"`);
      else if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
        check(v, schema.additionalProperties, root, `${path}/${k}`, errors);
      }
    }
  }
}

/** Returns a list of error strings; empty when the value is valid. */
export function validate(value, schema) {
  const errors = [];
  check(value, schema, schema, "", errors);
  return errors;
}
