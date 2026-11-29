const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { CloudWatchClient, PutMetricDataCommand } = require('@aws-sdk/client-cloudwatch');

// Integración con AWS (Amazon S3 y Amazon CloudWatch).
// Solo se activa con AWS_ENABLED=true; si no (por ejemplo en GitHub Actions), no hace nada.
// Si AWS falla, la reserva NO se ve afectada: el error solo se registra en el log.

const NAMESPACE = 'ReservaAndina';
let s3;
let cloudwatch;

const estaHabilitado = () => process.env.AWS_ENABLED === 'true';

function clientes() {
  if (!s3) {
    const config = { region: process.env.AWS_REGION || 'us-east-1', maxAttempts: 2 };
    s3 = new S3Client(config);
    cloudwatch = new CloudWatchClient(config);
  }
  return { s3, cloudwatch };
}

// Arma el registro que se guarda en S3 (una línea JSON, lista para Athena)
function construirEvento(tipo, reserva) {
  return {
    evento: tipo,
    reserva_id: reserva.id,
    experiencia_id: reserva.experiencia_id,
    fecha: reserva.fecha,
    personas: Number(reserva.personas),
    total: Number(reserva.total),
    estado: reserva.estado,
    registrado_en: new Date().toISOString()
  };
}

// Métricas que se envían a CloudWatch según el tipo de evento
function construirMetricas(tipo, reserva) {
  const metricas = {
    creada: [
      { MetricName: 'ReservasCreadas', Value: 1, Unit: 'Count' },
      { MetricName: 'IngresosEstimados', Value: Number(reserva.total), Unit: 'None' }
    ],
    confirmada: [{ MetricName: 'ReservasConfirmadas', Value: 1, Unit: 'Count' }],
    cancelada: [{ MetricName: 'ReservasCanceladas', Value: 1, Unit: 'Count' }]
  };
  return metricas[tipo] || [];
}

async function registrarEvento(tipo, reserva) {
  if (!estaHabilitado()) {
    return { habilitado: false };
  }
  const evento = construirEvento(tipo, reserva);
  const { s3: clienteS3, cloudwatch: clienteCW } = clientes();

  const [guardado, metrica] = await Promise.allSettled([
    clienteS3.send(new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: `eventos/${Date.now()}-${tipo}-reserva-${reserva.id}.json`,
      Body: JSON.stringify(evento),
      ContentType: 'application/json'
    })),
    clienteCW.send(new PutMetricDataCommand({
      Namespace: NAMESPACE,
      MetricData: construirMetricas(tipo, reserva)
    }))
  ]);

  if (guardado.status === 'rejected') {
    console.error('AWS S3 - evento no guardado:', guardado.reason.message);
  }
  if (metrica.status === 'rejected') {
    console.error('AWS CloudWatch - métrica no enviada:', metrica.reason.message);
  }
  return {
    habilitado: true,
    s3: guardado.status === 'fulfilled',
    cloudwatch: metrica.status === 'fulfilled'
  };
}

module.exports = { registrarEvento, construirEvento, construirMetricas };
