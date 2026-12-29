import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";

const BUCKET_NAME = "semma-private";
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB por archivo tras compresión
const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const VALID_ROLES = new Set(["entrega", "recibe", "ambos"]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RFC_REGEX = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;

// Límite básico de tasa en memoria por instancia (defensa adicional)
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 15;
const rateLimiter = new Map<string, number[]>();

function getCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigin = (Deno.env.get("ALLOWED_ORIGIN") || "").trim();
  const reqOrigin = req.headers.get("origin") || "";

  let allowOrigin = "*";
  if (configuredOrigin && configuredOrigin !== "*") {
    const allowedList = configuredOrigin
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean);
    allowOrigin = allowedList.includes(reqOrigin) ? reqOrigin : allowedList[0];
  }

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const timestamps = (rateLimiter.get(clientKey) || []).filter(
    (t) => now - t < RATE_WINDOW_MS,
  );
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    rateLimiter.set(clientKey, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimiter.set(clientKey, timestamps);
  return true;
}

function isValidImageSignature(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length < 12) return false;
  if (mime === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  if (mime === "image/webp") {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

function parseBooleanField(value: FormDataEntryValue | null): boolean {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "on";
}

function normalizePhone10(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("52")) {
    return digits.slice(2);
  }
  return null;
}

async function validateImageFile(
  entry: FormDataEntryValue | null,
  label: string,
): Promise<{ bytes: Uint8Array; mime: string; ext: string } | { error: string }> {
  if (!(entry instanceof File)) {
    return { error: `La fotografía del ${label} de la identificación es obligatoria.` };
  }
  const mime = (entry.type || "").toLowerCase();
  const ext = ALLOWED_MIME_TO_EXT[mime];
  if (!ext) {
    return {
      error: `Formato no permitido en ${label}. Usa JPG, PNG o WebP.`,
    };
  }
  if (entry.size <= 0 || entry.size > MAX_FILE_SIZE_BYTES) {
    return {
      error: `El archivo de ${label} excede el límite permitido de 5 MB.`,
    };
  }
  const buffer = await entry.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (!isValidImageSignature(bytes, mime)) {
    return {
      error: `El archivo de ${label} no corresponde a una imagen válida.`,
    };
  }
  return { bytes, mime, ext };
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método no permitido." }, 405, corsHeaders);
  }

  const forwardedFor = req.headers.get("x-forwarded-for") || "unknown";
  const clientIp = forwardedFor.split(",")[0].trim();
  if (!checkRateLimit(clientIp)) {
    return jsonResponse(
      { error: "Demasiados envíos en pocos minutos. Intenta nuevamente más tarde." },
      429,
      corsHeaders,
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { error: "Configuración de servidor incompleta." },
      500,
      corsHeaders,
    );
  }

  const contentType = req.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return jsonResponse(
      { error: "El envío debe usar multipart/form-data." },
      400,
      corsHeaders,
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return jsonResponse(
      { error: "No se pudo leer el formulario enviado." },
      400,
      corsHeaders,
    );
  }

  // Honeypot anti-spam
  const honeypot = String(formData.get("website") || "").trim();
  if (honeypot.length > 0) {
    return jsonResponse({ error: "Solicitud rechazada." }, 400, corsHeaders);
  }

  // Validación de campos del cliente particular
  const nombre = String(formData.get("nombre_o_razon_social") || "").trim();
  const telefonoRaw = String(formData.get("telefono") || "").trim();
  const correo = String(formData.get("correo") || "").trim().toLowerCase();
  const rfc = String(formData.get("rfc") || "").trim().toUpperCase();
  const domicilio = String(formData.get("domicilio") || "").trim();
  const aceptaTerminos = parseBooleanField(formData.get("acepta_terminos"));

  if (nombre.length < 3 || nombre.length > 160) {
    return jsonResponse(
      { error: "Ingresa el nombre completo del cliente (mínimo 3 caracteres)." },
      400,
      corsHeaders,
    );
  }

  const telefono = normalizePhone10(telefonoRaw);
  if (!telefono) {
    return jsonResponse(
      { error: "Ingresa un número de teléfono válido de 10 dígitos." },
      400,
      corsHeaders,
    );
  }

  if (!correo || correo.length > 160 || !EMAIL_REGEX.test(correo)) {
    return jsonResponse(
      { error: "Ingresa un correo electrónico válido." },
      400,
      corsHeaders,
    );
  }

  if (rfc && !RFC_REGEX.test(rfc)) {
    return jsonResponse(
      { error: "El RFC debe tener 12 o 13 caracteres con formato válido." },
      400,
      corsHeaders,
    );
  }

  if (!aceptaTerminos) {
    return jsonResponse(
      { error: "Debes aceptar los términos, condiciones y Aviso de Privacidad de SEMMA." },
      400,
      corsHeaders,
    );
  }

  // Validación de persona que entrega y/o recibe
  const esMismoCliente = parseBooleanField(formData.get("es_mismo_cliente"));
  const personaNombreRaw = String(formData.get("persona_nombre") || "").trim();
  const personaNombre = personaNombreRaw || (esMismoCliente ? nombre : "");
  const personaRol = String(formData.get("persona_rol") || "").trim().toLowerCase();
  const personaAceptaTerminos = parseBooleanField(
    formData.get("persona_acepta_terminos"),
  );
  const fechaEntregaRaw = String(
    formData.get("fecha_entrega_recepcion") || "",
  ).trim();
  let fechaEntregaIso = new Date().toISOString();
  if (fechaEntregaRaw) {
    const parsedDate = new Date(fechaEntregaRaw);
    if (Number.isNaN(parsedDate.getTime())) {
      return jsonResponse(
        { error: "La fecha de entrega o recepción no es válida." },
        400,
        corsHeaders,
      );
    }
    fechaEntregaIso = parsedDate.toISOString();
  }

  if (personaNombre.length < 3 || personaNombre.length > 160) {
    return jsonResponse(
      { error: "Ingresa el nombre completo de la persona que entrega y/o recibe." },
      400,
      corsHeaders,
    );
  }

  if (!VALID_ROLES.has(personaRol)) {
    return jsonResponse(
      { error: "Selecciona un rol válido (entrega, recibe o ambos)." },
      400,
      corsHeaders,
    );
  }

  if (!personaAceptaTerminos) {
    return jsonResponse(
      {
        error:
          "La persona que entrega y/o recibe debe aceptar los términos y condiciones de SEMMA.",
      },
      400,
      corsHeaders,
    );
  }

  // Validación de imágenes anverso y reverso
  const frontValidated = await validateImageFile(formData.get("id_front"), "anverso");
  if ("error" in frontValidated) {
    return jsonResponse({ error: frontValidated.error }, 400, corsHeaders);
  }

  const backValidated = await validateImageFile(formData.get("id_back"), "reverso");
  if ("error" in backValidated) {
    return jsonResponse({ error: backValidated.error }, 400, corsHeaders);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const serverNow = new Date().toISOString();
  let createdClientId: string | null = null;
  const uploadedPaths: string[] = [];

  const rollback = async () => {
    if (uploadedPaths.length > 0) {
      await adminClient.storage.from(BUCKET_NAME).remove(uploadedPaths);
    }
    if (createdClientId) {
      await adminClient.from("clients").delete().eq("id", createdClientId);
    }
  };

  try {
    // 1. Insertar cliente (folio generado en servidor por semma_folio_seq)
    const { data: insertedClient, error: clientError } = await adminClient
      .from("clients")
      .insert({
        tipo: "particular",
        nombre_o_razon_social: nombre,
        telefono,
        correo,
        rfc: rfc || null,
        domicilio: domicilio ? domicilio.slice(0, 240) : null,
        acepta_terminos: true,
        terminos_aceptados_at: serverNow,
        origen: "publico",
      })
      .select("id, folio, created_at")
      .single();

    if (clientError || !insertedClient) {
      console.error("Error insertando cliente:", clientError);
      return jsonResponse(
        { error: "No fue posible guardar el registro. Intenta de nuevo." },
        500,
        corsHeaders,
      );
    }

    createdClientId = insertedClient.id;
    const personId = crypto.randomUUID();
    const frontPath = `identificaciones/${createdClientId}/${personId}/anverso-${crypto.randomUUID()}.${frontValidated.ext}`;
    const backPath = `identificaciones/${createdClientId}/${personId}/reverso-${crypto.randomUUID()}.${backValidated.ext}`;

    // 2. Subir anverso al bucket privado semma-private
    const { error: frontUploadError } = await adminClient.storage
      .from(BUCKET_NAME)
      .upload(frontPath, frontValidated.bytes, {
        contentType: frontValidated.mime,
        upsert: false,
      });

    if (frontUploadError) {
      console.error("Error subiendo anverso:", frontUploadError);
      await rollback();
      return jsonResponse(
        { error: "Error al resguardar la foto del anverso de identificación." },
        500,
        corsHeaders,
      );
    }
    uploadedPaths.push(frontPath);

    // 3. Subir reverso al bucket privado semma-private
    const { error: backUploadError } = await adminClient.storage
      .from(BUCKET_NAME)
      .upload(backPath, backValidated.bytes, {
        contentType: backValidated.mime,
        upsert: false,
      });

    if (backUploadError) {
      console.error("Error subiendo reverso:", backUploadError);
      await rollback();
      return jsonResponse(
        { error: "Error al resguardar la foto del reverso de identificación." },
        500,
        corsHeaders,
      );
    }
    uploadedPaths.push(backPath);

    // 4. Insertar persona que entrega y/o recibe
    const { error: personError } = await adminClient
      .from("handover_persons")
      .insert({
        id: personId,
        client_id: createdClientId,
        rol: personaRol,
        es_mismo_cliente: esMismoCliente,
        nombre_completo: personaNombre,
        id_front_path: frontPath,
        id_back_path: backPath,
        acepta_terminos: true,
        terminos_aceptados_at: serverNow,
        fecha_entrega_recepcion: fechaEntregaIso,
      });

    if (personError) {
      console.error("Error insertando handover_persons:", personError);
      await rollback();
      return jsonResponse(
        { error: "Error al registrar los datos de entrega/recepción." },
        500,
        corsHeaders,
      );
    }

    // 5. Devolver únicamente respuesta mínima sin rutas privadas ni IDs internos
    return jsonResponse(
      {
        folio: insertedClient.folio,
        created_at: insertedClient.created_at,
      },
      201,
      corsHeaders,
    );
  } catch (err) {
    console.error("Excepción en submit-public-registration:", err);
    await rollback();
    return jsonResponse(
      { error: "Ocurrió un error inesperado procesando tu registro." },
      500,
      corsHeaders,
    );
  }
});
