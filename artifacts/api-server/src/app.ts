import express, {
  type Express,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { loadSession } from "./lib/auth";
import { databaseConfigError, runMigrations } from "@workspace/db";
import { sharePage } from "./lib/share-page";

const app: Express = express();

// Replit y la mayoría de hostings ponen un proxy delante: necesario para req.ip y cookies seguras.
app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
// Sin CORS: la web y la API viven en el mismo dominio, así nadie más puede usar la sesión.
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

// Sin base configurada, solo responden las rutas que ayudan a configurarla.
const WORKS_WITHOUT_DB = new Set(["/api/healthz", "/api/creator", "/api/setup/status", "/api/setup"]);
app.use((req: Request, res: Response, next: NextFunction) => {
  if (databaseConfigError && !WORKS_WITHOUT_DB.has(req.path)) {
    res.status(503).json({ message: databaseConfigError, setup: true });
    return;
  }
  next();
});

// Aplica migraciones pendientes una vez por instancia (idempotente, con candado).
// Así un cambio de esquema llega a producción solo con desplegar.
let migrated: Promise<void> | null = null;
app.use(async (_req: Request, _res: Response, next: NextFunction) => {
  if (databaseConfigError) return next();
  try {
    await (migrated ??= runMigrations().catch((err) => {
      migrated = null;
      throw err;
    }));
    next();
  } catch (err) {
    logger.error({ err }, "auto-migration failed");
    next(err);
  }
});

// La sesión se carga después de migrar: así la primera visita tras un despliegue
// con columnas nuevas no pierde la sesión del vecino.
app.use(loadSession);
// Link público de un lugar: el HTML de la app con su portada y texto para la vista previa de WhatsApp.
app.get("/e/:slug", sharePage);
app.use("/api", router);

app.use("/api", (_req: Request, res: Response) => {
  res.status(404).json({ message: "Ruta no encontrada." });
});

// Express 5 envía aquí los errores de handlers async.
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err && typeof err === "object" && (err as { name?: string }).name === "ZodError") {
    res.status(400).json({ message: "Datos inválidos.", issues: (err as { issues?: unknown }).issues });
    return;
  }
  if (isMissingTable(err)) {
    res.status(503).json({ message: "Faltan las tablas de la base. Abre /setup para crearlas.", setup: true });
    return;
  }
  req.log?.error({ err }, "unhandled error");
  res.status(500).json({ message: "Algo falló de nuestro lado. Inténtalo de nuevo." });
});

/** 42P01 = la tabla no existe: la base está conectada pero falta la configuración inicial. */
function isMissingTable(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "42P01" || e?.cause?.code === "42P01";
}

export default app;
