"""Tiny declarative router.

    @route('POST', '/api/tasks')
    def save_task(req):            # req.json, req.query, req.con
        ...
        return {'ok': True}        # dict -> JSON 200, (dict, 404) -> custom status

Handlers run inside a database transaction (req.con) that is committed *before* the response is written.
Routes that talk to the network pass tx=False and open their own short transactions."""
from dataclasses import dataclass, field

ROUTES = {}


class ApiError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


@dataclass
class Request:
    method: str
    path: str
    query: dict
    json: dict
    headers: object
    con: object = None
    extra: dict = field(default_factory=dict)

    def arg(self, name, default=''):
        v = self.query.get(name, [default])
        return v[0] if isinstance(v, list) else v

    def int_arg(self, name):
        try:
            return int(self.arg(name, '0'))
        except ValueError:
            raise ApiError('Invalid number: ' + name)


def route(method, path, tx=True, mutates=None):
    """Register a handler. `mutates` defaults to True for everything except GET."""
    def deco(fn):
        ROUTES[(method, path)] = (fn, tx, (method != 'GET') if mutates is None else mutates)
        return fn
    return deco


def resolve(method, path):
    return ROUTES.get((method, path))
