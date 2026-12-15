"""Compute the Gaussian log score for independent records with two covariance modes."""


def marginal_score(prediction, gamma, width, *, log_y, stat, compound, total, xp):
    """Score a log residual with diagonal variance and two independent modes."""
    residual = log_y - xp.log(xp.maximum(prediction, 1e-300))
    inverse = 1 / (stat + gamma**2)
    compound_precision = 1 + total(compound**2 * inverse)
    compound_residual = total(compound * residual * inverse)
    coupling = width * total(compound * inverse)
    norm_precision = 1 + width**2 * total(inverse) - coupling**2 / compound_precision
    norm_residual = width * total(residual * inverse) - coupling * compound_residual / compound_precision
    quadratic = (xp.sum(residual**2 * inverse, axis=-1) -
                 xp.sum(compound_residual**2 / compound_precision + norm_residual**2 / norm_precision,
                        axis=-1))
    log_determinant = (xp.sum(xp.log(2 * xp.pi / inverse), axis=-1) +
                       xp.sum(xp.log(compound_precision) + xp.log(norm_precision), axis=-1))
    return -0.5 * (quadratic + log_determinant)
