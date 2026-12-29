import { SHOP_INFO } from './formatters.js';

/**
 * Texto legal y Aviso de Privacidad de SEMMA Servicio Automotriz.
 * Cumplimiento integral con la Ley Federal de Protección de Datos Personales
 * en Posesión de los Particulares (Nueva Ley DOF 20-03-2025; última reforma DOF 14-11-2025):
 * - Art. 15 Fracciones I a VI (todos los elementos obligatorios del Aviso Integral).
 * - Art. 16 Fracción II (Aviso Simplificado para medios electrónicos con Fr. I a IV + enlace al Integral).
 * - Arts. 7, 8, 9, 10, 11, 18, 19, 20, 21–34, 35–36 y 38–40.
 * - Autoridad competente: Secretaría Anticorrupción y Buen Gobierno.
 * - Garantía mínima del servicio: 90 días naturales.
 */
export function getLegalModalHtml() {
  return `
    <div class="legal-doc">
      <div class="legal-header-block">
        <h4>CARTA RESPONSIVA, TÉRMINOS DE USO, POLÍTICA DE SERVICIO Y AVISO DE PRIVACIDAD INTEGRAL</h4>
        <p><strong>${SHOP_INFO.name} (${SHOP_INFO.subtitle})</strong></p>
        <p>${SHOP_INFO.address} · Tel./WhatsApp: ${SHOP_INFO.phone} · Correo: ${SHOP_INFO.email}</p>
        <p>Horario de atención: ${SHOP_INFO.hours}</p>
        <p><em>Marco legal aplicable: Ley Federal de Protección de Datos Personales en Posesión de los Particulares (DOF 20-03-2025, última reforma DOF 14-11-2025).</em></p>
      </div>

      <section class="legal-section">
        <h5>1. Declaraciones y condiciones de recepción y servicio</h5>
        <ol>
          <li><strong>Procedencia lícita y posesión del vehículo:</strong> La persona titular o autorizada declara bajo protesta de decir verdad que es propietaria legítima o cuenta con autorización expresa para ingresar el vehículo a revisión y reparación, liberando a SEMMA Servicio Automotriz de responsabilidades relacionadas con propiedad, origen, adeudos o derechos de terceros.</li>
          <li><strong>Diagnóstico, cotización y autorización previa:</strong> Todo servicio se respalda con presupuesto por escrito en pesos mexicanos (MXN) con desglose de refacciones, mano de obra e IVA (16 %). Las cotizaciones tienen vigencia estándar de <strong>15 días naturales</strong>. Ningún trabajo adicional se realizará sin autorización previa verificable. Una cotización u orden interna no sustituye factura fiscal (CFDI).</li>
          <li><strong>Refacciones y piezas sustituidas:</strong> Por regla general se utilizan refacciones nuevas y apropiadas. Las piezas usadas, reconstruidas o aportadas por el cliente requieren autorización expresa; cuando las piezas son aportadas por el cliente, la garantía aplica únicamente sobre la mano de obra.</li>
          <li><strong>Objetos personales y estadía:</strong> El cliente debe retirar dinero, documentos originales y artículos de valor antes del ingreso. Tras notificar el término del servicio, el vehículo deberá recogerse oportunamente en los términos acordados en la orden.</li>
          <li><strong>Garantía mínima del servicio:</strong> Todos los trabajos realizados cuentan con <strong>garantía por escrito de 90 días naturales</strong> contados a partir de la entrega real del vehículo (o plazo mayor especificado en la orden). El tiempo en taller por garantía no se descuenta del plazo vigente. No cubre desgaste natural de piezas no intervenidas, accidentes, inundación, sobrecalentamiento por falta de niveles, mal uso, reparaciones por terceros ni defectos de refacciones aportadas por el cliente.</li>
          <li><strong>Garantía en servicios de mantenimiento y multa por almacenamiento:</strong> La garantía para los servicios de mantenimiento solo será aplicable en los <strong>30 días</strong> posteriores de haberse realizado el servicio, independientemente de la fecha en que haya sido recogido el vehículo. Cada <strong>24 horas</strong> en que el propietario o persona debidamente registrada en el sistema para la recolección del vehículo se demore en realizar dicha acción a partir de la fecha establecida por SEMMA al haber sido completado el servicio y enviarse la notificación al número de teléfono registrado en el sistema, será acreedora de una <strong>multa por almacenamiento del vehículo de $300.00 (trescientos pesos moneda nacional)</strong> acumulable hasta que se realice la recolección del bien o se disponga de este mismo por el medio que SEMMA considere conveniente.</li>
          <li><strong>Piezas y refacciones eléctricas:</strong> En el caso de piezas o refacciones eléctricas, SEMMA no se hará responsable de fallas una vez entregado el vehículo; el cliente deberá hacer válida la garantía de la pieza o refacción por sus propios medios.</li>
        </ol>
      </section>

      <section class="legal-section">
        <h5>2. Aviso de Privacidad Integral (LFPDPPP vigente — DOF 20-03-2025 / 14-11-2025)</h5>

        <p><strong>I. Identidad, domicilio del responsable y departamento de datos personales (Arts. 15 fr. I y 29):</strong><br>
        <strong>${SHOP_INFO.name} (${SHOP_INFO.subtitle})</strong>, con domicilio en <strong>${SHOP_INFO.address}</strong>, es responsable del tratamiento legítimo, controlado e informado de sus datos personales. Para atender cualquier solicitud relacionada con sus datos personales, SEMMA designa como <strong>Responsable de Datos Personales</strong> a la Administración del Taller, localizable en el correo <strong>${SHOP_INFO.email}</strong>, teléfono/WhatsApp <strong>${SHOP_INFO.phone}</strong> o directamente en el domicilio señalado.</p>

        <p><strong>II. Datos personales sometidos a tratamiento e identificación de datos sensibles (Arts. 2 fr. VI, 7, 8 y 15 fr. II):</strong></p>
        <ul>
          <li><em>Datos de identificación y contacto del titular o representante de flotilla:</em> nombre completo o razón social, nombre de contacto responsable (flotillas), teléfono/WhatsApp, correo electrónico y domicilio (opcional).</li>
          <li><em>Datos fiscales/patrimoniales opcionales (requieren consentimiento expreso conforme al Art. 7):</em> Registro Federal de Contribuyentes (RFC), únicamente si solicita factura fiscal (CFDI).</li>
          <li><em>Datos de acreditación de quien entrega y/o recibe el vehículo:</em> nombre completo, rol (entrega, recibe o ambos) y <strong>fotografías legibles de anverso y reverso de su identificación oficial vigente (INE, licencia de conducir o pasaporte)</strong>.</li>
          <li><em>Datos técnicos y documentales del vehículo y servicio:</em> placas, kilometraje, nivel de combustible, detalles estéticos, marca, modelo, año, color, número de serie (VIN), falla reportada, evidencias fotográficas de estado/reparación, cotizaciones y comprobantes de refacciones.</li>
          <li><strong>Datos personales sensibles:</strong> SEMMA <strong>NO recaba ni trata datos personales sensibles</strong> (origen racial o étnico, estado de salud, información genética, creencias religiosas, filosóficas o morales, opiniones políticas o preferencia sexual, conforme al Art. 2 fr. VI de la Ley).</li>
        </ul>

        <div class="legal-callout">
          <strong>Uso y resguardo exclusivo de fotografías de identificación oficial:</strong>
          SEMMA recaba y resguarda de forma explícita las fotografías de anverso y reverso de la identificación oficial vigente <strong>únicamente para acreditar la identidad de quien entrega y/o recibe el vehículo, vincular la entrega-recepción de la unidad e integrar el expediente de la Carta Responsiva</strong>. Dichas imágenes se almacenan en infraestructura privada cifrada con control de acceso restringido (Row Level Security y almacenamiento privado sin acceso público), accesibles exclusivamente por el administrador autorizado de SEMMA mediante enlaces temporales firmados de corta duración.
        </div>

        <p><strong>III. Finalidades del tratamiento y distinción de consentimiento (Arts. 7, 9 fr. IV, 11 y 15 fr. III):</strong></p>
        <ul>
          <li><strong>Finalidades primarias (necesarias para la relación jurídica de servicio, Art. 9 fr. IV):</strong> acreditar la identidad del titular y de quien entrega/recibe el vehículo; asignar folio único de registro; elaborar inventario de recepción, diagnóstico, cotizaciones y Carta Responsiva; ejecutar y dar seguimiento a la reparación; enviar notificaciones estrictamente operativas del servicio; administrar la garantía de 90 días naturales; gestionar cobranza, emisión de CFDI y atención a reclamaciones o requerimientos de autoridad competente. Al marcar las casillas de este formulario, la persona titular otorga su <strong>consentimiento expreso por medios electrónicos (Art. 7)</strong> para el tratamiento de los datos fiscales opcionales y el resguardo de las fotografías de identificación oficial.</li>
          <li><strong>Finalidades secundarias (que requerirían consentimiento adicional):</strong> SEMMA <strong>no trata sus datos personales para finalidades secundarias</strong> como mercadotecnia, publicidad o prospección comercial. Conforme al Art. 11 de la Ley, si en el futuro se pretendiera tratar los datos para una finalidad distinta a las aquí establecidas, se recabará nuevamente su consentimiento previo.</li>
        </ul>

        <p><strong>IV. Opciones y medios para limitar el uso o divulgación de sus datos (Art. 15 fr. IV):</strong><br>
        Usted puede limitar el uso o divulgación de sus datos personales en cualquier momento solicitando su inscripción en el <strong>Listado Interno de Exclusión de SEMMA</strong> mediante mensaje al correo <strong>${SHOP_INFO.email}</strong>, al WhatsApp <strong>${SHOP_INFO.phone}</strong> o en recepción física del taller, indicando su nombre completo y folio. Asimismo, puede inscribirse en el Registro Público para Evitar Publicidad (REPEP) a cargo de la PROFECO.</p>

        <p><strong>V. Transferencias de datos y remisiones a encargados (Arts. 2 fr. XII y XX, 35 y 36):</strong><br>
        SEMMA <strong>no vende, renta ni cede</strong> sus datos personales ni sus identificaciones a terceros. El almacenamiento en la nube del sistema se realiza a través de proveedores tecnológicos en calidad de <em>personas encargadas</em> (Art. 2 fr. XII) bajo medidas de seguridad y confidencialidad. <strong>Cláusula de transferencia (Art. 35):</strong> SEMMA <strong>no efectúa transferencias a terceros que requieran su consentimiento</strong>; únicamente podrán realizarse transferencias sin consentimiento cuando se actualice alguno de los supuestos previstos en el <strong>Art. 36 de la Ley</strong> (cumplimiento de obligaciones legales/fiscales CFDI ante el SAT, mantenimiento o cumplimiento de la relación jurídica, defensa de derechos en proceso judicial o requerimiento fundado de autoridad competente). En cualquier transferencia fuera del Art. 36, SEMMA recabará su consentimiento previo y el tercero receptor asumirá las mismas obligaciones de este Aviso.</p>

        <p><strong>VI. Seguridad, vulneraciones y confidencialidad (Arts. 18, 19 y 20):</strong><br>
        SEMMA mantiene medidas de seguridad administrativas, técnicas y físicas para proteger sus datos contra daño, pérdida, alteración, destrucción o uso, acceso o tratamiento no autorizado (Art. 18). En caso de ocurrir una <strong>vulneración de seguridad</strong> que afecte de forma significativa sus derechos patrimoniales o morales, SEMMA le informará de manera inmediata para que pueda tomar las medidas correspondientes en defensa de sus derechos (Art. 19). Todo el personal y encargados que intervengan en cualquier fase del tratamiento están obligados a guardar estricta <strong>confidencialidad</strong>, obligación que subsistirá aun después de finalizar su relación con SEMMA (Art. 20).</p>

        <p><strong>VII. Conservación, bloqueo y supresión (Arts. 2 fr. III, 10, 24 y 25):</strong><br>
        Sus datos y fotografías de identificación se conservarán únicamente mientras subsista la relación de servicio, la vigencia de la garantía de 90 días y los plazos legales o fiscales aplicables. Una vez cumplidas dichas finalidades, los datos pasarán por el <strong>periodo de bloqueo</strong> correspondiente al plazo de prescripción legal o contractual (sin poder ser tratados durante el bloqueo) y posteriormente serán suprimidos definitivamente tanto de la base de datos como del almacenamiento privado, dando aviso a la persona titular cuando derive de una solicitud de cancelación (Art. 24), salvo los supuestos de excepción del Art. 25. Los datos relativos al incumplimiento de obligaciones contractuales, en su caso, serán eliminados una vez transcurridos 72 meses (Art. 10).</p>

        <p><strong>VIII. Medios y procedimiento para ejercer Derechos ARCO y revocación del consentimiento (Arts. 7, 15 fr. V y 21 a 34):</strong><br>
        Usted o su representante legal puede ejercer en cualquier momento sus derechos de <strong>Acceso, Rectificación, Cancelación y Oposición (ARCO)</strong> —incluyendo oposición por causa legítima o frente a tratamientos automatizados (Art. 26; SEMMA no toma decisiones automatizadas sin intervención humana)—, así como <strong>revocar su consentimiento en cualquier momento sin efectos retroactivos</strong> (Art. 7). El ejercicio de un derecho ARCO no es requisito previo ni impide el ejercicio de otro (Art. 21).</p>
        <p><em>Cómo presentar su solicitud (Art. 28):</em> Envíe su solicitud al correo <strong>${SHOP_INFO.email}</strong>, al WhatsApp <strong>${SHOP_INFO.phone}</strong> o por escrito en <strong>${SHOP_INFO.address}</strong>, incluyendo:</p>
        <ol>
          <li>Nombre completo de la persona titular y correo electrónico, teléfono o domicilio para recibir notificaciones;</li>
          <li>Copia de identificación oficial vigente que acredite su identidad (o documento que acredite personalidad e identidad de su representante legal);</li>
          <li>Descripción clara y precisa de los datos personales sobre los que busca ejercer el derecho (salvo en derecho de acceso);</li>
          <li>Descripción del derecho ARCO a ejercer o solicitud de revocación (en <em>rectificación</em>, indicar las modificaciones y aportar documentación soporte, Art. 30); y</li>
          <li>Cualquier elemento que facilite su localización (como folio <code>C-A-001</code>, <code>F-A-001</code>, <code>OT-A-001</code> o placas del vehículo).</li>
        </ol>
        <p><em>Plazos, modalidad de entrega y gratuidad (Arts. 31, 32 y 34):</em> SEMMA comunicará la determinación adoptada en un plazo máximo de <strong>20 días hábiles</strong> contados desde la recepción de su solicitud y, de resultar procedente, la hará efectiva dentro de los <strong>15 días hábiles</strong> siguientes (plazos ampliables una sola vez por un periodo igual cuando lo justifiquen las circunstancias, Art. 31). El acceso se entregará mediante documentos electrónicos (PDF/correo) o copias simples en recepción (Art. 32). El ejercicio de los derechos ARCO es <strong>gratuito</strong> (solo podrán cubrirse gastos justificados de envío o reproducción, sin costo si aporta medio electrónico; en reiteraciones menores a 12 meses no excederá de 3 UMAs salvo cambios sustanciales al aviso, Art. 34). Al proceder la cancelación, SEMMA elimina definitivamente tanto los registros en base de datos como las fotografías almacenadas.</p>

        <p><strong>IX. Cambios al Aviso de Privacidad (Art. 15 fr. VI):</strong><br>
        Cualquier modificación al presente Aviso de Privacidad será comunicada a las personas titulares mediante: (1) su publicación actualizada en este portal web de registro, (2) aviso visible en la recepción física del taller en ${SHOP_INFO.address}, y (3) notificación por correo electrónico o WhatsApp cuando se trate de cambios sustanciales o nuevas finalidades que requieran consentimiento adicional.</p>

        <p><strong>X. Autoridad garante y Procedimiento de Protección de Derechos (Arts. 2 fr. XV, 38 y 40):</strong><br>
        Si considera que su derecho a la protección de datos personales ha sido vulnerado, o ante falta o inconformidad con la respuesta a su solicitud ARCO, puede presentar una solicitud de protección de datos ante la <strong>Secretaría Anticorrupción y Buen Gobierno</strong> dentro de los <strong>15 días hábiles</strong> siguientes a la fecha en que se le comunique la respuesta o a partir de que venza el plazo de respuesta previsto en la Ley (Art. 40).</p>
      </section>
    </div>
  `;
}

/**
 * Aviso de Privacidad Simplificado para medios electrónicos (Art. 16 Fracción II LFPDPPP 2025).
 * Contiene obligatoriamente las Fracciones I a IV del Artículo 15 y señala el sitio/enlace
 * donde puede consultarse el Aviso de Privacidad Integral.
 */
export const SIMPLIFIED_PRIVACY_NOTICE = `Aviso de Privacidad Simplificado (Art. 16 fr. II LFPDPPP 2025): (I) Responsable: ${SHOP_INFO.name} (${SHOP_INFO.subtitle}), domicilio en ${SHOP_INFO.address}. (II) Datos recabados: identificación, contacto, datos fiscales opcionales (RFC) y fotografías de anverso y reverso de identificación oficial vigente de quien entrega/recibe el vehículo; NO se recaban datos personales sensibles. (III) Finalidades: exclusivamente primarias y necesarias para acreditar identidad, vincular la entrega/recepción del vehículo, emitir folio, cotizar, integrar la Carta Responsiva, dar seguimiento al servicio, garantía de 90 días y facturación (CFDI); no tratamos datos para finalidades secundarias comerciales. (IV) Limitar uso/divulgación y Derechos ARCO (20+15 días hábiles, gratuito): solicítelo en ${SHOP_INFO.email}, WhatsApp ${SHOP_INFO.phone} o en recepción. Autoridad garante: Secretaría Anticorrupción y Buen Gobierno.`;
