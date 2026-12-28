import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  calculateQuoteItem,
  isValidEmail,
  isValidRfc,
  normalizePhone10,
  summarizeQuoteItems,
} from '../src/lib/formatters.js';
import {
  buildSafeBackupDataset,
  buildSafeCsvString,
} from '../src/admin/exportUtils.js';
import {
  buildCartaResponsivaHtml,
  buildCotizacionPrintHtml,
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
          kilometraje: 65000,
          nivel_combustible: '1/2',
          estatus: 'en_revision',
          quote_items: [calculateQuoteItem(1000, false)],
          vehicle_attachments: [
            {
              id: 'a1',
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
      expect(output).toContain('FKP-412-A');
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

  it('Carta Responsiva incluye 90 días de garantía, logotipo, teléfono y anexo opcional', () => {
    const withoutAnnex = buildCartaResponsivaHtml({
      client,
      vehicle,
      handoverPersons: [],
      includeIdAnnex: false,
      signedIdUrls: [],
    });

    expect(withoutAnnex).toContain('90 días naturales');
    expect(withoutAnnex).not.toContain('30 días');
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
    expect(html).toContain('1,740.00');
  });

  it('Aviso de privacidad informa explícitamente resguardo de INE y LFPDPPP 2025', () => {
    const legal = getLegalModalHtml();
    expect(legal).toContain('LFPDPPP');
    expect(legal).toContain('Secretaría Anticorrupción y Buen Gobierno');
    expect(legal).toContain('20 días hábiles');
    expect(legal).toContain('15 días hábiles');
    expect(legal).toContain('anverso y reverso');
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
