"""Public Garage validation messages shared by the model and HTTP handlers."""


class GarageError(ValueError):
    """A user-facing reason without local paths, input fragments or parser details."""
