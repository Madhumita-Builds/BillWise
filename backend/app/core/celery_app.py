import os
from hashlib import sha256

from sqlalchemy.engine import make_url

from celery import Celery
from celery.schedules import crontab

from app.core.config import settings

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")


def queue_namespace(database_url: str, environment: str, demo: bool) -> str:
    """Keep credentials out of routing keys, including after a secret rotation."""
    url = make_url(database_url)
    scope = (environment, demo, url.host, url.port, url.database)
    return "billwise_" + sha256(repr(scope).encode()).hexdigest()[:24]


namespace = queue_namespace(settings.database_url, settings.app_env, settings.demo_mode)

celery_app = Celery(
    "billwise_worker",
    broker=REDIS_URL,
    backend=REDIS_URL,
    include=["app.jobs.tasks"],
)

BEAT_SCHEDULE_TYPE = os.getenv("BEAT_SCHEDULE_TYPE", "cron")
if BEAT_SCHEDULE_TYPE == "interval":
    _minutes = int(os.getenv("BEAT_INTERVAL_MINUTES", "15"))
    _renewal_schedule = crontab(minute=f"*/{_minutes}")
else:
    _hour = int(os.getenv("BEAT_CRON_HOUR", "20"))
    _minute = int(os.getenv("BEAT_CRON_MINUTE", "30"))
    _renewal_schedule = crontab(hour=_hour, minute=_minute)

celery_app.conf.beat_schedule = {} if settings.public_demo else {
    "process_billing_renewals_daily": {
        "task": "tasks.process_billing_renewals",
        "schedule": _renewal_schedule,
    },
    "process_dunning_retries_daily": {
        "task": "tasks.process_dunning_retries",
        "schedule": crontab(hour=1, minute=0),
        "kwargs": {"simulate_success": False},
    },
    "mark_overdue_invoices_daily": {
        "task": "tasks.mark_overdue_invoices",
        "schedule": crontab(hour=0, minute=30),
    },
}

celery_app.conf.update(
    task_default_queue=namespace,
    broker_transport_options={"global_keyprefix": namespace + ":"},
    result_backend_transport_options={"global_keyprefix": namespace + ":"},
    beat_schedule_filename=f"celerybeat-schedule-{namespace}",
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
)
