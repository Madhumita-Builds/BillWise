import os
from celery import Celery
from celery.schedules import crontab

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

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

celery_app.conf.beat_schedule = {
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
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
)
