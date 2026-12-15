"""Public entry points shared by the paper notebook and asset generators."""

from .benchmark import render_accuracy_cost
from .introductory import render_introductory_figures

__all__ = ["render_accuracy_cost", "render_introductory_figures"]
