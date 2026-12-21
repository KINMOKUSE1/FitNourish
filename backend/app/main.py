from app.admin import router as admin_router
from app.auth import app as app
from app.profiles.router import router as profiles_router
from app.relations.router import router as relations_router

app.include_router(admin_router)
app.include_router(relations_router)
app.include_router(profiles_router)
