# Reglas para trabajar en este repo

- **Nunca dar a Miguel una instrucción operativa sin verificarla en el código actual.** Deploy, `/setup`, migraciones, variables de entorno, pasos en Vercel o Neon: antes de decirle que haga algo, confirma en el código que es necesario y que no tiene efectos secundarios (por ejemplo, reenviar `/setup` anula su llave de creador). `replit.md` puede estar desactualizado: el código manda. Si no se puede verificar, dilo claramente en lugar de instruir.
- No cambiar código hasta que Miguel lo apruebe: primero se propone, luego se hace en un PR.
- Las migraciones se aplican solas al desplegar (`artifacts/api-server/src/app.ts`). Deben ser compatibles hacia atrás.
