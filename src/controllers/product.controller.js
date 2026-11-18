const productModel = require('../models/product.model');

const ALLOWED = ['category_id', 'name', 'description', 'price', 'image', 'stock', 'active'];
const error = (message, status = 400) => Object.assign(new Error(message), { status });

function parseId(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw error('ID inválido');
  return n;
}

function validateProduct(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw error('Envía un objeto JSON');
  const keys = Object.keys(body);
  if (!keys.length || keys.some((key) => !ALLOWED.includes(key))) throw error('Campos de producto inválidos');
  const required = ['category_id', 'name', 'price', 'stock'];
  if (!partial && required.some((key) => !Object.hasOwn(body, key))) throw error(`Obligatorios: ${required.join(', ')}`);
  const data = {};
  if (Object.hasOwn(body, 'category_id')) data.category_id = parseId(body.category_id);
  if (Object.hasOwn(body, 'name')) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 150) throw error('Nombre inválido (máximo 150 caracteres)');
    data.name = body.name.trim();
  }
  if (Object.hasOwn(body, 'description')) {
    if (body.description !== null && (typeof body.description !== 'string' || body.description.length > 5000)) throw error('Descripción inválida');
    data.description = body.description;
  }
  if (Object.hasOwn(body, 'price')) {
    const value = String(body.price);
    if (!/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(value) || Number(value) > 99999999.99) {
      throw error('Precio inválido (hasta 2 decimales)');
    }
    data.price = value;
  }
  if (Object.hasOwn(body, 'stock')) {
    if (!Number.isSafeInteger(body.stock) || body.stock < 0 || body.stock > 1000000) throw error('Stock inválido (entero entre 0 y 1000000)');
    data.stock = body.stock;
  }
  if (Object.hasOwn(body, 'image')) {
    if (body.image !== null) {
      if (typeof body.image !== 'string' || body.image.length > 1000) throw error('URL de imagen inválida');
      try {
        const url = new URL(body.image);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Protocolo inválido');
      } catch { throw error('La imagen debe ser una URL http(s) válida'); }
    }
    data.image = body.image;
  }
  if (Object.hasOwn(body, 'active')) {
    if (typeof body.active !== 'boolean') throw error('active debe ser booleano');
    data.active = body.active;
  }
  if (!partial) {
    data.description ??= null;
    data.image ??= null;
    data.active ??= true;
  }
  return data;
}

function handleDbError(err, next) {
  if (err.code === 'ER_DUP_ENTRY') return next(error('Ya existe un producto con ese nombre', 409));
  if (err.code === 'ER_NO_REFERENCED_ROW_2') return next(error('La categoría indicada no existe'));
  return next(err);
}

async function list(req, res, next) {
  try {
    const categorySlug = req.query.categoria;
    if (categorySlug !== undefined && (typeof categorySlug !== 'string' || categorySlug.length > 80)) throw error('Categoría inválida');
    res.json(await productModel.list({ categorySlug: categorySlug || null }));
  } catch (err) { next(err); }
}

async function listAll(req, res, next) {
  try { res.json(await productModel.list({ includeInactive: true })); }
  catch (err) { next(err); }
}

async function categories(req, res, next) {
  try { res.json(await productModel.listCategories()); }
  catch (err) { next(err); }
}

async function detail(req, res, next) {
  try {
    const product = await productModel.findById(parseId(req.params.id));
    if (!product) throw error('Producto no encontrado', 404);
    res.json(product);
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try { res.status(201).json(await productModel.create(validateProduct(req.body))); }
  catch (err) { handleDbError(err, next); }
}

async function update(req, res, next) {
  try {
    const id = parseId(req.params.id);
    if (!await productModel.findById(id, { includeInactive: true })) throw error('Producto no encontrado', 404);
    res.json(await productModel.update(id, validateProduct(req.body, true)));
  } catch (err) { handleDbError(err, next); }
}

async function remove(req, res, next) {
  try {
    const id = parseId(req.params.id);
    if (!await productModel.findById(id, { includeInactive: true })) throw error('Producto no encontrado', 404);
    res.json({ message: 'Producto desactivado', product: await productModel.deactivate(id) });
  } catch (err) { next(err); }
}

module.exports = { list, listAll, categories, detail, create, update, remove };
