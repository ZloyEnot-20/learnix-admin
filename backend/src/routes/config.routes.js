import { Router } from "express"
import { authenticate, isPlatformStaff, isSuperAdmin } from "../middleware/auth.js"
import { validate } from "../middleware/validate.js"
import { updateConfigSchema } from "../validators/schemas.js"
import * as ctrl from "../controllers/config.controller.js"

const router = Router()

router.use(authenticate, isPlatformStaff)

router.get("/", ctrl.getConfig)
// Global platform config changes are super_admin-only (LX-206).
router.patch("/", isSuperAdmin, validate(updateConfigSchema), ctrl.updateConfig)

export default router
