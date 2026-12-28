import { SHOP_INFO } from './formatters.js';

/**
 * Texto legal actualizado de SEMMA Servicio Automotriz:
 * - Alineado con la LFPDPPP vigente (2025), plazos ARCO (20 + 15 días hábiles)
 *   y autoridad supervisora Secretaría Anticorrupción y Buen Gobierno.
 * - Informa de forma explícita y transparente el resguardo privado de fotografías
 *   de anverso y reverso de identificación oficial vigente bajo acceso exclusivo
 *   del administrador.
 * - Garantía mínima de 90 días naturales.
 */
export function getLegalModalHtml() {
  return `
    <div class="legal-doc">
      <div class="legal-header-block">
        <h4>CARTA RESPONSIVA, POLÍTICA DE SERVICIO Y AVISO DE PRIVACIDAD</h4>
        <p><strong>${SHOP_INFO.name} (${SHOP_INFO.subtitle})</strong></p>
        <p>${SHOP_INFO.address} · Tel./WhatsApp: ${SHOP_INFO.phone} · Correo: ${SHOP_INFO.email}</p>
        <p>Horario de atención: ${SHOP_INFO.hours}</p>
      </div>

      <section class="legal-section">
        <h5>1. Declaraciones y condiciones de recepción y servicio</h5>
        <ol>
          <li><strong>Procedencia lícita y posesión del vehículo:</strong> El titular o la persona autorizada declara bajo protesta de decir verdad que cuenta con la propiedad legítima o autorización expresa para ingresar la unidad a revisión y reparación, liberando a SEMMA Servicio Automotriz de responsabilidades derivadas de propiedad, origen, adeudos o derechos de terceros.</li>
          <li><strong>Diagnóstico, cotización y autorización previa:</strong> Todo servicio se respalda con presupuesto por escrito en pesos mexicanos (MXN) con desglose de refacciones, mano de obra e IVA (16 %). Las cotizaciones tienen vigencia estándar de <strong>15 días naturales</strong>. Ningún trabajo adicional se realizará sin autorización previa verificable. Una cotización u orden interna no sustituye factura fiscal (CFDI).</li>
          <li><strong>Refacciones y piezas sustituidas:</strong> Por regla general se utilizan refacciones nuevas y apropiadas. Las piezas usadas, reconstruidas o aportadas por el cliente requieren autorización expresa; cuando las piezas son aportadas por el cliente, la garantía aplica únicamente sobre la mano de obra.</li>
          <li><strong>Objetos personales y estadía:</strong> El cliente debe retirar dinero, documentos originales y artículos de valor antes del ingreso. Tras notificar el término del servicio, el vehículo deberá recogerse oportunamente en los términos acordados en la orden.</li>
          <li><strong>Garantía mínima del servicio:</strong> Todos los trabajos realizados cuentan con <strong>garantía por escrito de 90 días naturales</strong> contados a partir de la entrega real del vehículo (o plazo mayor especificado en la orden). El tiempo en taller por garantía no se descuenta del plazo vigente. No cubre desgaste natural de piezas no intervenidas, accidentes, inundación, sobrecalentamiento por falta de niveles, mal uso, reparaciones por terceros ni defectos de refacciones aportadas por el cliente.</li>
        </ol>
      </section>

      <section class="legal-section">
        <h5>2. Aviso de Privacidad Integral (LFPDPPP vigente 2025)</h5>
        <p><strong>Responsable del tratamiento:</strong> ${SHOP_INFO.name} (${SHOP_INFO.subtitle}), con domicilio en ${SHOP_INFO.address}, es responsable del tratamiento y protección de sus datos personales conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP 2025).</p>

        <p><strong>Datos personales y documentación que recabamos:</strong></p>
        <ul>
          <li>Datos de identificación y contacto del cliente titular o representante de flotilla: nombre completo o razón social, teléfono/WhatsApp, correo electrónico, domicilio y RFC (opcional para emisión de CFDI).</li>
          <li>Datos de la persona autorizada que entrega y/o recibe el vehículo: nombre completo, rol (entrega, recibe o ambos) y <strong>fotografías legibles de anverso y reverso de su identificación oficial vigente (INE, licencia de conducir o pasaporte)</strong>.</li>
          <li>Datos técnicos y documentales del vehículo y servicio: placas, kilometraje, nivel de combustible, detalles estéticos, evidencias fotográficas de estado/reparación, cotizaciones y comprobantes de refacciones.</li>
        </ul>

        <div class="legal-callout">
          <strong>Uso y resguardo exclusivo de fotografías de identificación oficial:</strong>
          SEMMA recaba y resguarda de forma explícita las fotografías de anverso y reverso de la identificación oficial vigente <strong>únicamente para acreditar la identidad de quien entrega y/o recibe el vehículo, vincular la entrega-recepción de la unidad e integrar el expediente de la Carta Responsiva</strong>. Dichas imágenes se almacenan en infraestructura privada con control de acceso restringido (Row Level Security y almacenamiento privado sin acceso público), accesibles exclusivamente por el administrador autorizado de SEMMA mediante enlaces temporales firmados.
        </div>

        <p><strong>Finalidades primarias necesarias:</strong> Identificación y acreditación de titular y persona que entrega/recibe; apertura de folio único; recepción e inventario vehicular; diagnóstico, elaboración y seguimiento de cotizaciones; ejecución de reparaciones y notificaciones operativas del servicio; integración de Carta Responsiva; control de garantías de 90 días; cobranza y facturación fiscal (CFDI).</p>

        <p><strong>Transferencias y seguridad:</strong> SEMMA <strong>no vende, renta ni cede</strong> sus datos ni sus identificaciones a terceros con fines comerciales. Únicamente podrán transferirse para facturación fiscal (CFDI), proveedores tecnológicos de alojamiento bajo obligaciones de confidencialidad o por requerimiento fundado de autoridad competente.</p>

        <p><strong>Conservación y supresión:</strong> Los datos, expedientes y fotografías de identificación se conservarán únicamente durante la relación activa de servicio, el periodo de garantía vigente y los plazos legales/fiscales aplicables, tras lo cual serán eliminados de forma definitiva tanto de la base de datos como del almacenamiento privado.</p>

        <p><strong>Derechos ARCO y revocación del consentimiento:</strong> Usted puede ejercer sus derechos de <strong>Acceso, Rectificación, Cancelación y Oposición (ARCO)</strong> o revocar su consentimiento enviando solicitud a <strong>${SHOP_INFO.email}</strong>, al WhatsApp <strong>${SHOP_INFO.phone}</strong> o directamente en el domicilio del taller, señalando su nombre completo, medio de respuesta y el derecho que desea ejercer. SEMMA comunicará la resolución en un plazo máximo de <strong>20 días hábiles</strong> y, de resultar procedente, la hará efectiva dentro de los <strong>15 días hábiles</strong> siguientes conforme a la LFPDPPP 2025. Al ejercer la cancelación, SEMMA elimina definitivamente tanto los registros en base de datos como las fotografías almacenadas.</p>

        <p><strong>Autoridad supervisora:</strong> En caso de considerar vulnerado su derecho a la protección de datos personales, puede acudir ante la <strong>Secretaría Anticorrupción y Buen Gobierno</strong>, autoridad federal competente conforme a la legislación vigente en México.</p>
      </section>
    </div>
  `;
}

export const SIMPLIFIED_PRIVACY_NOTICE = `${SHOP_INFO.name} (${SHOP_INFO.subtitle}), con domicilio en ${SHOP_INFO.address}, recabará sus datos de contacto y las fotografías de anverso y reverso de la identificación oficial de quien entrega/recibe únicamente para acreditar identidad, vincular la recepción/entrega del vehículo e integrar la Carta Responsiva bajo resguardo privado exclusivo del administrador. Derechos ARCO (20+15 días hábiles) en ${SHOP_INFO.email} o ${SHOP_INFO.phone}. Autoridad supervisora: Secretaría Anticorrupción y Buen Gobierno (LFPDPPP 2025).`;
