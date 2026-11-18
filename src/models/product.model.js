const pool = require('../config/db');

function normalizeProduct(row) {
  if (!row) return null;
  return {
    ...row,
    price: Number(row.price),
    stock: Number(row.stock),
    active: Boolean(row.active),
  };
}

const SELECT_FIELDS = `
  p.id, p.nombre AS name, p.descripcion AS description,
  p.precio AS price, p.imagen_url AS image, p.stock,
  p.activo AS active, p.categoria_id AS category_id,
  c.nombre AS category, c.slug AS category_slug,
  p.creado_en AS created_at, p.actualizado_en AS updated_at
`;

async function list({ includeInactive = false, categorySlug = null } = {}) {
  const filters = [];
  const params = [];
  if (!includeInactive) filters.push('p.activo = 1');
  if (categorySlug) {
    filters.push('c.slug = ?');
    params.push(categorySlug);
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const [rows] = await pool.execute(`
    SELECT ${SELECT_FIELDS}
    FROM productos p JOIN categorias c ON c.id = p.categoria_id
    ${where} ORDER BY c.orden, p.id
  `, params);
  return rows.map(normalizeProduct);
}

async function findById(id, { includeInactive = false } = {}) {
  const [rows] = await pool.execute(`
    SELECT ${SELECT_FIELDS}
    FROM productos p JOIN categorias c ON c.id = p.categoria_id
    WHERE p.id = ? ${includeInactive ? '' : 'AND p.activo = 1'} LIMIT 1
  `, [id]);
  return normalizeProduct(rows[0]);
}

async function listCategories() {
  const [rows] = await pool.execute(`
    SELECT id, nombre AS name, slug, eyebrow, titulo AS title,
           descripcion AS description, orden AS sort_order
    FROM categorias WHERE activo = 1 ORDER BY orden, id
  `);
  return rows;
}

async function create(data) {
  const [result] = await pool.execute(`
    INSERT INTO productos (categoria_id, nombre, descripcion, precio, imagen_url, stock, activo)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [data.category_id, data.name, data.description, data.price, data.image, data.stock, data.active ? 1 : 0]);
  return findById(result.insertId, { includeInactive: true });
}

async function update(id, data) {
  const columns = {
    category_id: 'categoria_id', name: 'nombre', description: 'descripcion',
    price: 'precio', image: 'imagen_url', stock: 'stock', active: 'activo'
  };
  const fields = Object.keys(columns).filter((key) => Object.hasOwn(data, key));
  if (!fields.length) return findById(id, { includeInactive: true });
  const sql = fields.map((key) => `${columns[key]} = ?`).join(', ');
  const params = fields.map((key) => key === 'active' ? (data[key] ? 1 : 0) : data[key]);
  await pool.execute(`UPDATE productos SET ${sql} WHERE id = ?`, [...params, id]);
  return findById(id, { includeInactive: true });
}

async function deactivate(id) {
  await pool.execute('UPDATE productos SET activo = 0 WHERE id = ?', [id]);
  return findById(id, { includeInactive: true });
}

module.exports = { list, findById, listCategories, create, update, deactivate };
