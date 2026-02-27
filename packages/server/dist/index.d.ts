import { Hono } from 'hono';
type AppVariables = {
    userId: string;
};
declare const app: Hono<{
    Variables: AppVariables;
}, import("hono/types").BlankSchema, "/">;
export { app };
//# sourceMappingURL=index.d.ts.map