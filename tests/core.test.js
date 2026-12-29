import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  REPUVE_URL,
  SHOP_INFO,
  buildDocumentFilename,
  calculateQuoteItem,
  formatSemmaFolio,
  isValidEmail,
  isValidRfc,
  isValidVin,
  normalizePhone10,
  normalizeVin,
  summarizeQuoteItems,
} from '../src/lib/formatters.js';
import {
  buildSafeBackupDataset,
  buildSafeCsvString,
} from '../src/admin/exportUtils.js';
import {
  buildCartaResponsivaHtml,
  buildCotizacionPrintHtml,
  buildOrdenTrabajoPrintHtml,
} from '../src/admin/printTemplates.js';
import { getLegalModalHtml, SIMPLIFIED_PRIVACY_NOTICE } from '../src/lib/legalText.js';

function collectClientFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      collectClientFiles(full, out);
    } else if (/\.(js|html)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe('Cotización: cálculos de Subtotal, IVA 16% y Gran Total', () => {
  it('calcula correctamente "Más IVA (16%)" (incluye_iva = false)', () => {
    const res1 = calculateQuoteItem(1000, false);
    expect(res1).toEqual({
      costo: 1000,
      incluye_iva: false,
      subtotal: 1000,
      iva: 160,
      gran_total: 1160,
    });

    const res2 = calculateQuoteItem(123.45, false);
    expect(res2.subtotal).toBe(123.45);
    expect(res2.iva).toBe(19.75);
    expect(res2.gran_total).toBe(143.2);
  });

  it('calcula correctamente "Ya incluye IVA" (incluye_iva = true) con suma exacta a 2 decimales', () => {
    const res1 = calculateQuoteItem(1160, true);
    expect(res1).toEqual({
      costo: 1160,
      incluye_iva: true,
      subtotal: 1000,
      iva: 160,
      gran_total: 1160,
    });

    const res2 = calculateQuoteItem(100, true);
    expect(res2.subtotal).toBe(86.21);
    expect(res2.iva).toBe(13.79);
    expect(res2.gran_total).toBe(100);
    expect(Number((res2.subtotal + res2.iva).toFixed(2))).toBe(res2.gran_total);
  });

  it('suma correctamente múltiples conceptos mixtos', () => {
    const items = [
      calculateQuoteItem(1500, false),
      calculateQuoteItem(1160, true),
      calculateQuoteItem(100, true),
    ];
    const summary = summarizeQuoteItems(items);
    expect(summary.subtotal).toBe(2586.21);
    expect(summary.iva).toBe(413.79);
    expect(summary.gran_total).toBe(3000);
  });
});

describe('Validadores de cliente', () => {
  it('valida teléfonos de 10 dígitos México (con o sin prefijo 52)', () => {
    expect(normalizePhone10('844 555 0192')).toBe('8445550192');
    expect(normalizePhone10('+52 812-323-8270')).toBe('8123238270');
    expect(normalizePhone10('844123')).toBeNull();
  });

  it('valida correos y RFC opcionales', () => {
    expect(isValidEmail('cliente@ejemplo.mx')).toBe(true);
    expect(isValidEmail('correo-invalido')).toBe(false);
    expect(isValidRfc('')).toBe(true);
    expect(isValidRfc('HERC850312ABC')).toBe(true);
    expect(isValidRfc('SMM010101AB1')).toBe(true);
    expect(isValidRfc('INVALIDO')).toBe(false);
  });

  it('valida VIN de exactamente 17 caracteres alfanuméricos y URL oficial de REPUVE', () => {
    expect(normalizeVin(' 3n1ck3cd5kl000101 ')).toBe('3N1CK3CD5KL000101');
    expect(isValidVin('')).toBe(true);
    expect(isValidVin('3N1CK3CD5KL000101')).toBe(true);
    expect(isValidVin('3N1CK3CD5KL00010')).toBe(false);
    expect(isValidVin('3N1CK3CD5KL0001019')).toBe(false);
    expect(isValidVin('3N1CK3CD5KL00010-')).toBe(false);
    expect(REPUVE_URL).toBe('https://www2.repuve.gob.mx:8443/ciudadania/');
  });

  it('genera folios C/F/OT por serie alfabética A-Z sin Ñ cada 999 registros y nombres de archivo estándar', () => {
    expect(formatSemmaFolio('C', 1)).toBe('C-A-001');
    expect(formatSemmaFolio('C', 999)).toBe('C-A-999');
    expect(formatSemmaFolio('C', 1000)).toBe('C-B-001');
    expect(formatSemmaFolio('F', 1)).toBe('F-A-001');
    expect(formatSemmaFolio('F', 1998)).toBe('F-B-999');
    expect(formatSemmaFolio('F', 1999)).toBe('F-C-001');
    expect(formatSemmaFolio('OT', 1)).toBe('OT-A-001');
    expect(formatSemmaFolio('C', 14 * 999)).toBe('C-N-999');
    expect(formatSemmaFolio('C', 14 * 999 + 1)).toBe('C-O-001');
    expect(formatSemmaFolio('OT', 26 * 999)).toBe('OT-Z-999');
    expect(formatSemmaFolio('OT', 26 * 999 + 1)).toBe('OT-AA-001');

    expect(buildDocumentFilename('orden_trabajo', 'OT-A-001')).toBe('Orden_de_Trabajo_OT-A-001');
    expect(buildDocumentFilename('carta', 'C-A-001')).toBe('Carta_Responsiva_C-A-001');
    expect(buildDocumentFilename('carta', 'F-A-001')).toBe('Carta_Responsiva_F-A-001');
    expect(buildDocumentFilename('cotizacion', 'OT-A-001')).toBe('Cotizacion_OT-A-001');
  });
});

describe('Exportación segura CSV / JSON sin fuga de identificaciones', () => {
  const sampleClients = [
    {
      id: 'c1',
      folio: 'REG-0001',
      tipo: 'particular',
      origen: 'publico',
      nombre_o_razon_social: 'Juan Pérez',
      telefono: '8445550101',
      correo: 'juan@ejemplo.mx',
      rfc: 'PEPJ850101ABC',
      acepta_terminos: true,
      terminos_aceptados_at: '2026-12-24T10:00:00Z',
      created_at: '2026-12-24T10:00:00Z',
      handover_persons: [
        {
          id: 'p1',
          nombre_completo: 'Juan Pérez',
          rol: 'ambos',
          es_mismo_cliente: true,
          id_front_path: 'identificaciones/c1/p1/anverso-secret.jpg',
          id_back_path: 'identificaciones/c1/p1/reverso-secret.jpg',
          acepta_terminos: true,
          terminos_aceptados_at: '2026-12-24T10:00:00Z',
        },
      ],
      vehicles: [
        {
          id: 'v1',
          placas: 'FKP-412-A',
          marca: 'Nissan',
          modelo: 'March',
          anio: 2020,
          vin: '3N1CK3CD5KL000101',
          kilometraje: 65000,
          nivel_combustible: '1/2',
          estatus: 'en_revision',
          service_orders: [
            {
              id: 'so1',
              folio_orden: 'OT-0001',
              tipo_servicio: 'preventivo',
              tecnico_responsable: 'Ing. Roberto Martínez',
              placas_servicio: 'FKP-412-B',
              kilometraje: 72500,
              nivel_combustible: '3/4',
              estatus: 'en_reparacion',
              nombre_recibe_listo: 'Juan Pérez',
            },
          ],
          quote_items: [{ service_order_id: 'so1', ...calculateQuoteItem(1000, false) }],
          vehicle_attachments: [
            {
              id: 'a1',
              service_order_id: 'so1',
              storage_path: 'evidencias/v1/foto.jpg',
              signedUrl: 'https://example.supabase.co/storage/v1/object/sign/semma-private/secret?token=xyz',
            },
          ],
        },
      ],
    },
  ];

  it('excluye rutas privadas de INE, adjuntos y URLs firmadas en JSON y CSV', () => {
    const jsonText = JSON.stringify(buildSafeBackupDataset(sampleClients));
    const csvText = buildSafeCsvString(sampleClients);

    for (const output of [jsonText, csvText]) {
      expect(output).not.toContain('anverso-secret.jpg');
      expect(output).not.toContain('reverso-secret.jpg');
      expect(output).not.toContain('identificaciones/');
      expect(output).not.toContain('evidencias/');
      expect(output).not.toContain('token=xyz');
      expect(output).toContain('REG-0001');
      expect(output).toContain('OT-0001');
      expect(output).toContain('Ing. Roberto Martínez');
      expect(output).toContain('FKP-412-B');
    }
  });
});

describe('Plantillas imprimibles y textos legales (LFPDPPP 2025 / 90 días)', () => {
  const client = {
    folio: 'REG-0042',
    tipo: 'particular',
    nombre_o_razon_social: 'María López',
    telefono: '8445550199',
    correo: 'maria@ejemplo.mx',
    acepta_terminos: true,
    terminos_aceptados_at: '2026-12-24T12:00:00Z',
  };
  const vehicle = {
    placas: 'EW-1234-A',
    kilometraje: 82000,
    nivel_combustible: '3/4',
    detalles_esteticos: 'Rayón leve puerta derecha',
    nombre_recibe_listo: 'María López',
    estatus: 'en_revision',
    vigencia_cotizacion_dias: 15,
    fecha_ingreso: '2026-12-24T12:00:00Z',
  };

  it('Carta Responsiva incluye garantías, políticas de servicio, correo, logotipo, teléfono y anexo opcional', () => {
    const withoutAnnex = buildCartaResponsivaHtml({
      client,
      vehicle,
      handoverPersons: [],
      includeIdAnnex: false,
      signedIdUrls: [],
    });

    expect(withoutAnnex).toContain('90 días naturales');
    expect(withoutAnnex).toContain('servicios de mantenimiento solo será aplicable en los <strong>30 días</strong>');
    expect(withoutAnnex).toContain('$300.00 (trescientos pesos moneda nacional)');
    expect(withoutAnnex).toContain('piezas o refacciones eléctricas');
    expect(withoutAnnex).toContain('semma.emh.63@gmail.com');
    expect(withoutAnnex).toContain('logo_editado.jpeg');
    expect(withoutAnnex).toContain('812.323.8270');
    expect(withoutAnnex).toContain('Secretaría Anticorrupción y Buen Gobierno');
    expect(withoutAnnex).not.toContain('Anexo de Control Interno');

    const withAnnex = buildCartaResponsivaHtml({
      client,
      vehicle,
      handoverPersons: [{ nombre_completo: 'María López', rol: 'ambos' }],
      includeIdAnnex: true,
      signedIdUrls: [
        {
          nombre_completo: 'María López',
          rol: 'ambos',
          frontUrl: 'https://signed.example/front.jpg',
          backUrl: 'https://signed.example/back.jpg',
        },
      ],
    });
    expect(withAnnex).toContain('Anexo de Control Interno');
    expect(withAnnex).toContain('https://signed.example/front.jpg');
    expect(withAnnex).toContain('https://signed.example/back.jpg');
  });

  it('Cotización incluye desglose, totales y leyenda CFDI obligatoria', () => {
    const html = buildCotizacionPrintHtml({
      client,
      vehicle,
      quoteItems: [
        {
          categoria: 'mano_obra',
          descripcion: 'Afinación mayor',
          ...calculateQuoteItem(1500, false),
        },
      ],
    });
    expect(html).toContain('Esta cotización no sustituye factura fiscal (CFDI)');
    expect(html).toContain('90 días naturales');
    expect(html).toContain('$300.00 (trescientos pesos moneda nacional)');
    expect(html).toContain('piezas o refacciones eléctricas');
    expect(html).toContain('semma.emh.63@gmail.com');
    expect(html).toContain('1,740.00');
  });

  it('Orden de Trabajo incluye folio OT, técnico responsable, datos fijos del vehículo y precios opcionales', () => {
    const vehicleWithFixed = {
      ...vehicle,
      marca: 'Ford',
      modelo: 'F-150',
      anio: 2019,
      color: 'Blanco',
      vin: '1FTEW1EP7HF000202',
    };
    const serviceOrder = {
      folio_orden: 'OT-0015',
      placas_servicio: 'EW-9999-Z',
      kilometraje: 96400,
      nivel_combustible: '1/4',
      detalles_esteticos: 'Abolladura nueva en defensa trasera',
      nombre_recibe_listo: 'Carlos Ruiz',
      tecnico_responsable: 'Miguel Ángel Torres',
      tipo_servicio: 'correctivo',
      estatus: 'en_reparacion',
      falla_reportada: 'Ruido en baleros delanteros',
      notas_internas: 'Conservar piezas usadas',
      fecha_ingreso: '2026-12-28T14:00:00Z',
    };
    const quoteItems = [
      {
        categoria: 'mano_obra',
        descripcion: 'Cambio de baleros delanteros',
        ...calculateQuoteItem(1800, false),
      },
    ];

    const shopFloorHtml = buildOrdenTrabajoPrintHtml({
      client,
      vehicle: vehicleWithFixed,
      serviceOrder,
      quoteItems,
      showPrices: false,
    });
    expect(shopFloorHtml).toContain('OT-0015');
    expect(shopFloorHtml).toContain('REG-0042');
    expect(shopFloorHtml).toContain('Miguel Ángel Torres');
    expect(shopFloorHtml).toContain('1FTEW1EP7HF000202');
    expect(shopFloorHtml).toContain('EW-9999-Z');
    expect(shopFloorHtml).toContain('96,400 km');
    expect(shopFloorHtml).toContain('Carlos Ruiz');
    expect(shopFloorHtml).not.toContain('2,088.00');

    const adminCopyHtml = buildOrdenTrabajoPrintHtml({
      client,
      vehicle: vehicleWithFixed,
      serviceOrder,
      quoteItems,
      showPrices: true,
    });
    expect(adminCopyHtml).toContain('2,088.00');
  });

  it('Aviso de privacidad integral, políticas de servicio y datos de contacto cumplen requisitos vigentes', () => {
    expect(SHOP_INFO.email).toBe('semma.emh.63@gmail.com');
    expect(SHOP_INFO.hours).toBe('Lunes a viernes 9:00–18:00 h');
    expect(SHOP_INFO.hours.toLowerCase()).not.toContain('sábado');

    const legal = getLegalModalHtml();
    expect(legal).toContain('semma.emh.63@gmail.com');
    expect(legal).toContain('Lunes a viernes 9:00–18:00 h');
    expect(legal.toLowerCase()).not.toContain('sábado');
    expect(legal).toContain('servicios de mantenimiento solo será aplicable en los <strong>30 días</strong>');
    expect(legal).toContain('$300.00 (trescientos pesos moneda nacional)');
    expect(legal).toContain('piezas o refacciones eléctricas');
    // Art. 15 Fr. I–VI
    expect(legal).toContain('DOF 20-03-2025');
    expect(legal).toContain('DOF 14-11-2025');
    expect(legal).toContain('NO recaba ni trata datos personales sensibles'); // Art. 15 fr. II
    expect(legal).toContain('Finalidades primarias'); // Art. 15 fr. III
    expect(legal).toContain('Finalidades secundarias'); // Art. 15 fr. III
    expect(legal).toContain('Listado Interno de Exclusión'); // Art. 15 fr. IV
    expect(legal).toContain('20 días hábiles'); // Art. 31
    expect(legal).toContain('15 días hábiles'); // Art. 31 / Art. 40
    expect(legal).toContain('gratuito'); // Art. 34
    expect(legal).toContain('Cambios al Aviso de Privacidad'); // Art. 15 fr. VI
    // Arts. 19, 20, 24, 29, 35, 36 y 40
    expect(legal).toContain('vulneración de seguridad'); // Art. 19
    expect(legal).toContain('confidencialidad'); // Art. 20
    expect(legal).toContain('periodo de bloqueo'); // Art. 24
    expect(legal).toContain('Responsable de Datos Personales'); // Art. 29
    expect(legal).toContain('Cláusula de transferencia'); // Art. 35
    expect(legal).toContain('Art. 36'); // Art. 36
    expect(legal).toContain('Secretaría Anticorrupción y Buen Gobierno'); // Art. 2 fr. XV / Art. 38
    expect(legal).toContain('anverso y reverso');
    // Art. 16 Fr. II (Aviso simplificado)
    expect(SIMPLIFIED_PRIVACY_NOTICE).toContain('Art. 16 fr. II');
    expect(SIMPLIFIED_PRIVACY_NOTICE).toContain('NO se recaban datos personales sensibles');
    expect(SIMPLIFIED_PRIVACY_NOTICE).toContain('Limitar uso/divulgación');
    expect(SIMPLIFIED_PRIVACY_NOTICE).toContain('Secretaría Anticorrupción y Buen Gobierno');
  });
});

describe('Seguridad estática del frontend', () => {
  it('no contiene referencias a service_role ni persistencia de datos en localStorage', () => {
    const root = resolve(process.cwd());
    const files = [
      join(root, 'index.html'),
      join(root, 'admin', 'index.html'),
      ...collectClientFiles(join(root, 'src')),
    ];

    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      expect(content, `Archivo ${file} no debe mencionar service_role de forma ejecutable`).not.toMatch(
        /SUPABASE_SERVICE_ROLE_KEY|service_role_key/i
      );
      expect(content, `Archivo ${file} no debe usar localStorage`).not.toMatch(
        /\blocalStorage\b/
      );
    }
  });
});
