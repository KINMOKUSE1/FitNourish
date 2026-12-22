from app.admin import router as admin_router
from app.ai.router import router as ai_router
from app.ai.stages.router import router as stage_router
from app.auth import app as app
from app.avatars.router import router as avatars_router
from app.health import router as health_router
from app.library.router import router as library_router
from app.meals.router import router as meals_router
from app.messages.router import router as messages_router
from app.metrics.router import router as metrics_router
from app.photos.body_limit import UploadLimit
from app.photos.router import router as photos_router
from app.plans.delivery import router as delivery_router
from app.plans.drafts import router as drafts_router
from app.plans.lifecycle import router as lifecycle_router
from app.plans.preview import router as preview_router
from app.plans.templates import router as templates_router
from app.profiles.router import router as profiles_router
from app.progress.router import router as progress_router
from app.relations.router import router as relations_router
from app.workouts.router import router as workouts_router

app.include_router(admin_router)
app.include_router(health_router)
app.include_router(ai_router)
app.include_router(stage_router)
app.include_router(avatars_router)
app.include_router(relations_router)
app.include_router(profiles_router)
app.include_router(progress_router)
app.include_router(metrics_router)
app.include_router(photos_router)
app.include_router(library_router)
app.include_router(drafts_router)
app.include_router(lifecycle_router)
app.include_router(templates_router)
app.include_router(preview_router)
app.include_router(delivery_router)
app.include_router(workouts_router)
app.include_router(meals_router)
app.include_router(messages_router)
app.add_middleware(UploadLimit)
