from logging.config import fileConfig

from alembic import context
from geoalchemy2 import alembic_helpers

from app import models  # noqa: F401  (registers tables on Base.metadata)
from app.db import Base, engine

if context.config.config_file_name is not None:
    fileConfig(context.config.config_file_name)


def include_object(obj, name, type_, reflected, compare_to):
    # The postgis image also installs tiger/topology extensions; their tables are
    # on the search_path but are not ours. Only manage tables our models define.
    if type_ == "table" and reflected and compare_to is None:
        return False
    return alembic_helpers.include_object(obj, name, type_, reflected, compare_to)


def run_migrations_online() -> None:
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=Base.metadata,
            # Teach autogenerate about PostGIS types/indexes and skip spatial_ref_sys.
            include_object=include_object,
            process_revision_directives=alembic_helpers.writer,
            render_item=alembic_helpers.render_item,
        )
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
