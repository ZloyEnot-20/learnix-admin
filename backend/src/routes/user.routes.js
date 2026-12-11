import { Router } from "express"
import { authenticate, isPlatformStaff, isSuperAdmin } from "../middleware/auth.js"
import { validate } from "../middleware/validate.js"
import { idParamSchema, createUserSchema, updateUserSchema } from "../validators/schemas.js"
import * as ctrl from "../controllers/user.controller.js"

const router = Router()

router.use(authenticate, isPlatformStaff)

router.get("/", ctrl.listUsers)
// Platform staff CRUD is super_admin-only (LX-206).
router.post("/", isSuperAdmin, validate(createUserSchema), ctrl.createUser)
router.patch("/:id", isSuperAdmin, validate(updateUserSchema), ctrl.updateUser)
router.delete("/:id", isSuperAdmin, validate(idParamSchema), ctrl.deleteUser)

export default router
