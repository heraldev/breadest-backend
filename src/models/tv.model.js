const pool = require('../config/db');

const FIELDS = `
  id, titulo, subtitulo, tipo, url_media,
  color_fondo, color_texto, duracion_seg, orden,
  DATE_FORMAT(inicio_utc, '%Y-%m-%dT%H:%i:%sZ') AS inicio_utc,
  DATE_FORMAT(fin_utc, '%Y-%m-%dT%H:%i:%sZ') AS fin_utc,
  activo
`;

function normalize(row) {
  if (!row) return null;
  return {
    ...row,
    activo: Boolean(row.activo)
  };
}

async function findAll() {
  const [rows] = await pool.execute(`
    SELECT ${FIELDS}
    FROM tv_contenidos
    ORDER BY orden ASC, id DESC
  `);

  return rows.map(normalize);
}

async function findActive() {
  const [rows] = await pool.execute(`
    SELECT ${FIELDS}
    FROM tv_contenidos
    WHERE activo = 1
      AND (inicio_utc IS NULL OR inicio_utc <= UTC_TIMESTAMP())
      AND (fin_utc IS NULL OR fin_utc > UTC_TIMESTAMP())
    ORDER BY orden ASC, id ASC
  `);

  return rows.map(normalize);
}

async function findById(id) {
  const [rows] = await pool.execute(`
    SELECT ${FIELDS}
    FROM tv_contenidos
    WHERE id = ?
    LIMIT 1
  `, [id]);

  return normalize(rows[0]);
}

async function create(data) {
  const [result] = await pool.execute(`
    INSERT INTO tv_contenidos (
      titulo, subtitulo, tipo, url_media,
      color_fondo, color_texto, duracion_seg,
      orden, inicio_utc, fin_utc, activo
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    data.titulo,
    data.subtitulo,
    data.tipo,
    data.url_media,
    data.color_fondo,
    data.color_texto,
    data.duracion_seg,
    data.orden,
    data.inicio_utc,
    data.fin_utc,
    data.activo ? 1 : 0
  ]);

  return findById(result.insertId);
}

async function update(id, data) {
  const fields = Object.keys(data);

  if (!fields.length) return findById(id);

  const columns = fields.map(key => `${key} = ?`).join(', ');
  const values = fields.map(key =>
    key === 'activo' ? (data[key] ? 1 : 0) : data[key]
  );

  await pool.execute(
    `UPDATE tv_contenidos SET ${columns} WHERE id = ?`,
    [...values, id]
  );

  return findById(id);
}

async function deactivate(id) {
  await pool.execute(
    'UPDATE tv_contenidos SET activo = 0 WHERE id = ?',
    [id]
  );

  return findById(id);
}

module.exports = {
  findAll,
  findActive,
  findById,
  create,
  update,
  deactivate
};
