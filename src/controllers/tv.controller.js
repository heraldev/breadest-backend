const model = require('../models/tv.model');
const service = require('../services/tv.service');

function parseId(value) {
  const id = Number(value);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw service.fail('ID inválido');
  }

  return id;
}

const handler = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (err) {
    next(err);
  }
};

// Endpoint utilizado por Android TV
const feed = handler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    contenido: await model.findActive(),
    actualizado_en: new Date().toISOString()
  });
});

// Panel administrativo
const list = handler(async (req, res) => {
  res.json(await model.findAll());
});

const create = handler(async (req, res) => {
  const item = await service.create(req.body);
  res.status(201).json(item);
});

const update = handler(async (req, res) => {
  res.json(
    await service.update(parseId(req.params.id), req.body)
  );
});

const remove = handler(async (req, res) => {
  res.json(
    await service.deactivate(parseId(req.params.id))
  );
});

module.exports = {
  feed, list, create, update, remove
};
