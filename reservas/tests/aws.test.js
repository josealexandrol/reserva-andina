const { registrarEvento, construirEvento, construirMetricas } = require('../src/aws');

// Pruebas del módulo de AWS que no necesitan credenciales ni conexión a internet.

const reserva = {
  id: 7, experiencia_id: 2, fecha: '2026-12-03', personas: 2, total: '160.00', estado: 'pendiente'
};

test('construirEvento arma el registro JSON que se guarda en S3', () => {
  const evento = construirEvento('creada', reserva);
  expect(evento.evento).toBe('creada');
  expect(evento.reserva_id).toBe(7);
  expect(evento.total).toBe(160);
  expect(typeof evento.registrado_en).toBe('string');
});

test('construirMetricas envía ReservasCreadas e IngresosEstimados al crear', () => {
  const nombres = construirMetricas('creada', reserva).map((m) => m.MetricName);
  expect(nombres).toEqual(['ReservasCreadas', 'IngresosEstimados']);
  expect(construirMetricas('cancelada', reserva)[0].MetricName).toBe('ReservasCanceladas');
});

test('registrarEvento no hace nada si AWS_ENABLED no es true', async () => {
  const anterior = process.env.AWS_ENABLED;
  process.env.AWS_ENABLED = 'false';
  await expect(registrarEvento('creada', reserva)).resolves.toEqual({ habilitado: false });
  process.env.AWS_ENABLED = anterior;
});
