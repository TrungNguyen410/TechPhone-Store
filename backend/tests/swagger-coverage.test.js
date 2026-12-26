const request = require('supertest');
const { app, createUser, login } = require('./helpers');
const swaggerDocument = require('../src/config/swagger');

const httpMethods = new Set(['get', 'post', 'put', 'patch', 'delete']);

const operations = Object.entries(swaggerDocument.paths).flatMap(([path, pathItem]) =>
  Object.entries(pathItem)
    .filter(([method]) => httpMethods.has(method))
    .map(([method, operation]) => ({ path, method, operation, name: `${method.toUpperCase()} ${path}` })));

/**
 * Express 5 không lưu lại tiền tố khi mount router, nên ghi lại các lời gọi `router.use`
 * trong một registry riêng rồi duyệt cây router để lấy đủ danh sách endpoint thật.
 */
const collectRoutes = () => {
  const routes = new Set(['GET /health']);
  jest.isolateModules(() => {
    const { Router } = require('express');
    const mounts = [];
    const originalUse = Router.prototype.use;
    Router.prototype.use = function trackedUse(...args) {
      const prefix = typeof args[0] === 'string' ? args[0] : '';
      for (const handler of args.flat(Infinity)) {
        if (handler?.stack) mounts.push({ parent: this, prefix, child: handler });
      }
      return originalUse.apply(this, args);
    };

    try {
      const walk = (router, prefix) => {
        for (const { route } of router.stack) {
          if (!route) continue;
          const path = `${prefix}${route.path}`.replace(/\/$/, '').replace(/:(\w+)/g, '{$1}');
          for (const method of Object.keys(route.methods)) routes.add(`${method.toUpperCase()} ${path}`);
        }
        for (const mount of mounts) {
          if (mount.parent === router) walk(mount.child, `${prefix}${mount.prefix}`);
        }
      };
      walk(require('../src/routes'), '');
    } finally {
      Router.prototype.use = originalUse;
    }
  });
  return [...routes].sort();
};

const collectRefs = (node, refs = new Set()) => {
  if (!node || typeof node !== 'object') return refs;
  if (typeof node.$ref === 'string') refs.add(node.$ref);
  for (const value of Object.values(node)) collectRefs(value, refs);
  return refs;
};

const send = ({ method, path }, token) => {
  const call = request(app)[method](`/api${path.replace(/\{\w+\}/g, 'missing-id')}`);
  return token ? call.set('Authorization', `Bearer ${token}`) : call;
};

const roleOf = ({ operation }) => operation['x-role'];

describe('Swagger covers the whole API', () => {
  it('documents exactly the routes that Express serves', () => {
    const routes = collectRoutes();

    expect(routes.length).toBeGreaterThan(100);
    expect(operations.map(({ name }) => name).sort()).toEqual(routes);
  });

  it('gives every operation a unique id, a declared tag, a summary and a documented result', () => {
    const tags = new Set(swaggerDocument.tags.map(({ name }) => name));
    const incomplete = operations.filter(({ operation }) => (
      !operation.operationId
      || !operation.summary
      || !operation.tags?.length
      || operation.tags.some((tag) => !tags.has(tag))
      || !Object.keys(operation.responses || {}).some((status) => /^[23]\d\d$/.test(status))
    ));
    const ids = operations.map(({ operation }) => operation.operationId);

    expect(incomplete.map(({ name }) => name)).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('describes a request body, or states that there is none, for every POST and PUT', () => {
    const undocumented = operations.filter(({ method, operation }) => (
      ['post', 'put'].includes(method) && !operation.requestBody && !operation['x-no-body']
    ));

    expect(undocumented.map(({ name }) => name)).toEqual([]);
  });

  it('offers a ready-to-send example for every JSON request body', () => {
    const withoutExample = operations.filter(({ operation }) => {
      const content = operation.requestBody?.content['application/json'];
      return content && !content.examples && !Object.keys(content.example || {}).length;
    });

    expect(withoutExample.map(({ name }) => name)).toEqual([]);
  });

  it('only references components that exist', () => {
    const broken = [...collectRefs(swaggerDocument)].filter((ref) => (
      !ref.replace('#/', '').split('/').reduce((node, key) => node?.[key], swaggerDocument)
    ));

    expect(broken).toEqual([]);
  });
});

describe('Swagger security matches the middleware', () => {
  it('marks as protected exactly the operations that reject anonymous calls', async () => {
    const mismatches = [];
    for (const item of operations.filter(({ operation }) => !operation['x-webhook'])) {
      const { status, body } = await send(item);
      const rejected = status === 401 && body.message === 'Vui lòng đăng nhập để tiếp tục';
      if (rejected !== (roleOf(item) !== 'public')) mismatches.push(`${item.name} → ${status}`);
      if (rejected !== Boolean(item.operation.security?.length)) mismatches.push(`${item.name} security`);
    }

    expect(mismatches).toEqual([]);
  });

  it('marks as admin exactly the operations that reject customers', async () => {
    await createUser();
    const token = await login('0911111111');
    const mismatches = [];
    for (const item of operations.filter((candidate) => roleOf(candidate) !== 'public')) {
      const { status } = await send(item, token);
      if ((status === 403) !== (roleOf(item) === 'admin')) mismatches.push(`${item.name} → ${status}`);
    }

    expect(mismatches).toEqual([]);
  });
});
