import type {Context} from 'koa';

const userId = (ctx: Context): number => {
    if (!Number.isSafeInteger(ctx.state.user?.id)) ctx.throw(401, 'Please log in to write a review');
    return ctx.state.user.id;
};

export default {
    async list(ctx: Context) {
        ctx.body = {data: await strapi.service('api::review.review').list(ctx.params.documentId, ctx.query.page, ctx.query.pageSize)};
    },
    async create(ctx: Context) {
        const files = (ctx.request as any).files;
        if (files?.image && Array.isArray(files.image)) ctx.throw(400, 'Choose only one review image');
        ctx.body = {
            data: await strapi.service('api::review.review').submit(
                ctx.params.documentId, userId(ctx), ctx.request.body?.message, files?.image
            )
        };
    },
};
