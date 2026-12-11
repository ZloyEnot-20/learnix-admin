import { Router } from "express"
import { authenticate, isPlatformStaff } from "../middleware/auth.js"
import { validate } from "../middleware/validate.js"
import { securityQuerySchema } from "../validators/schemas.js"
import * as ctrl from "../controllers/security.controller.js"

const router = Router()

router.use(authenticate, isPlatformStaff)

router.get("/stats", ctrl.securityStats)
router.get("/", validate(securityQuerySchema), ctrl.listSecurityEvents)

export default router
