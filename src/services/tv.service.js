const model = require('../models/tv.model');

const fail = (message, status = 400) =>
  Object.assign(new Error(message), { status });

const ALLOWED = [
  'titulo', 'subtitulo', 'tipo', 'url_media',
  'color_fondo', 'color_texto', 'duracion_seg',
  'orden', 'inicio_utc', 'fin_utc', 'activo'
];

const COLORS = /^#[0-9a-fA-F]{6}$/;

function dateToSql(value) {
  if (value === null || value === '') return null;

  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    throw fail('Fecha inválida: usa ISO UTC');
  }

  const time = Date.parse(value);
  if (!Number.isFinite(time)) throw fail('Fecha inválida');

  return new Date(time).toISOString()
    .slice(0, 19).replace('T', ' ');
}

function validate(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw fail('Envía un objeto JSON');
  }

  const keys = Object.keys(body);
  if (!keys.length || keys.some(k => !ALLOWED.includes(k))) {
    throw fail('Campos no permitidos');
  }

  if (!partial && (!body.titulo || !body.tipo)) {
    throw fail('Título y tipo son obligatorios');
  }

  const data = {};

  if ('titulo' in body) {
    if (typeof body.titulo !== 'string' ||
        !body.titulo.trim() || body.titulo.length > 150) {
      throw fail('Título inválido');
    }
    data.titulo = body.titulo.trim();
  }

  if ('subtitulo' in body) {
    if (body.subtitulo !== null &&
        (typeof body.subtitulo !== 'string' ||
         body.subtitulo.length > 500)) {
      throw fail('Subtítulo inválido');
    }
    data.subtitulo = body.subtitulo || null;
  }

  if ('tipo' in body) {
    if (!['imagen', 'video', 'texto'].includes(body.tipo)) {
      throw fail('Tipo de anuncio inválido');
    }
    data.tipo = body.tipo;
  }

  if ('url_media' in body) {
    if (body.url_media === null || body.url_media === '') {
      data.url_media = null;
    } else {
      if (typeof body.url_media !== 'string' ||
          body.url_media.length > 1000) {
        throw fail('URL inválida');
      }

      try {
        const url = new URL(body.url_media);
        if (url.protocol !== 'https:') throw new Error();
        data.url_media = url.href;
      } catch {
        throw fail('La URL debe utilizar HTTPS');
      }
    }
  }

  for (const color of ['color_fondo', 'color_texto']) {
    if (color in body) {
      if (typeof body[color] !== 'string' ||
          !COLORS.test(body[color])) {
        throw fail(`Color inválido: ${color}`);
      }
      data[color] = body[color];
    }
  }

  if ('duracion_seg' in body) {
    if (!Number.isInteger(body.duracion_seg) ||
        body.duracion_seg < 3 || body.duracion_seg > 300) {
      throw fail('Duración entre 3 y 300 segundos');
    }
    data.duracion_seg = body.duracion_seg;
  }

  if ('orden' in body) {
    if (!Number.isSafeInteger(body.orden) ||
        body.orden < 0 || body.orden > 100000) {
      throw fail('Orden inválido');
    }
    data.orden = body.orden;
  }

  if ('activo' in body) {
    if (typeof body.activo !== 'boolean') {
      throw fail('Activo debe ser booleano');
    }
    data.activo = body.activo;
  }

  if ('inicio_utc' in body) {
    data.inicio_utc = dateToSql(body.inicio_utc);
  }

  if ('fin_utc' in body) {
    data.fin_utc = dateToSql(body.fin_utc);
  }

  if (!partial) {
    data.subtitulo ??= null;
    data.url_media ??= null;
    data.color_fondo ??= '#38251D';
    data.color_texto ??= '#FFF4DF';
    data.duracion_seg ??= 10;
    data.orden ??= 0;
    data.inicio_utc ??= null;
    data.fin_utc ??= null;
    data.activo ??= true;
  }

  return data;
}

function validateComplete(data) {
  if (['imagen', 'video'].includes(data.tipo) && !data.url_media) {
    throw fail('Imagen o video requieren una URL');
  }

  if (data.tipo === 'texto') data.url_media = null;

  const start = data.inicio_utc;
  const end = data.fin_utc;

  if (start && end && end <= start) {
    throw fail('La fecha final debe ser posterior a la inicial');
  }

  return data;
}

async function create(body) {
  const data = validateComplete(validate(body));
  return model.create(data);
}

async function update(id, body) {
  const current = await model.findById(id);
  if (!current) throw fail('Anuncio no encontrado', 404);

  const changes = validate(body, true);

  const merged = {
    ...current,
    inicio_utc: current.inicio_utc
      ? dateToSql(current.inicio_utc) : null,
    fin_utc: current.fin_utc
      ? dateToSql(current.fin_utc) : null,
    ...changes
  };

  validateComplete(merged);

  // Solo se actualizan los campos recibidos,
  // salvo la URL cuando se cambia a tipo texto.
  if (merged.tipo === 'texto') changes.url_media = null;

  return model.update(id, changes);
}

async function deactivate(id) {
  const current = await model.findById(id);
  if (!current) throw fail('Anuncio no encontrado', 404);
  return model.deactivate(id);
}

module.exports = { create, update, deactivate, fail };
