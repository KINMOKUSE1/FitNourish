from alembic import context
from sqlalchemy import create_engine

from app.ai import models as ai_models  # noqa: F401
from app.ai.stages import models as stage_models  # noqa: F401
from app.avatars import models as avatar_models  # noqa: F401
from app.config import Settings
from app.library import models as library_models  # noqa: F401
from app.meals import models as meal_models  # noqa: F401
from app.messages import models as message_models  # noqa: F401
from app.metrics import models as metric_models  # noqa: F401
from app.models import Base
from app.photos import models as photo_models  # noqa: F401
from app.plans import (
    delivery_models,  # noqa: F401
    nutrition_models,  # noqa: F401
)
from app.plans import models as plan_models  # noqa: F401
from app.profiles import models as profile_models  # noqa: F401
from app.relations import models  # noqa: F401
from app.workouts import models as workout_models  # noqa: F401

url = Settings().database_url
if not url:
    raise RuntimeError("Set DATABASE_URL before running migrations")
if context.is_offline_mode():
    context.configure(url=url, target_metadata=Base.metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
else:
    with create_engine(url).connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata)
        with context.begin_transaction():
            context.run_migrations()
