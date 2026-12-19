// Lv6: app/route.ts adds the /api namespace and mounts domain routes
import { userRoutes } from "../domains/user/routes.js"

declare const router: {
  basePath: (path: string) => { route: (path: string, routes: unknown) => unknown }
  group: (options: { prefix: string }, register: () => void) => void
}

// Hono: basePath + route
export const apiRoutes = router.basePath("/api").route("/users", userRoutes)

// Group form
export const registerRoutes = (): void => router.group({ prefix: "/api" }, () => {})
