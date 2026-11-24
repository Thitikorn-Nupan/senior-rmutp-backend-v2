import {factories} from '@strapi/strapi';

export default factories.createCoreController('api::product-category.product-category', ({strapi}) => ({
    async manageList(ctx) {
        ctx.set('Cache-Control', 'private, no-store');
        ctx.body = await strapi.service('api::product-category.management').list();
    },
    async manageSave(ctx) {
        ctx.body = {data: await strapi.service('api::product-category.management').save(ctx.params.documentId, ctx.request.body?.data)};
        ctx.status = ctx.params.documentId ? 200 : 201;
    },
    async manageDelete(ctx) {
        await strapi.service('api::product-category.management').remove(ctx.params.documentId);
        ctx.body = {data: {documentId: ctx.params.documentId}};
    },
}));
