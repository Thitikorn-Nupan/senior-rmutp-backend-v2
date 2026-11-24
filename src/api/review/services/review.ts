import {factories} from '@strapi/strapi';
import {errors} from '@strapi/utils';
import sharp from 'sharp';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

const uid = 'api::review.review';
const {ValidationError, NotFoundError} = errors;
const invalid = (message: string): never => {
    throw new ValidationError(message);
};

const reviewView = (review: any) => ({
    documentId: review.documentId,
    message: review.message,
    authorName: review.authorName,
    createdAt: review.createdAt,
    imageUrl: review.image?.url ?? null,
});

export default factories.createCoreService(uid, ({strapi}) => ({
    async list(productDocumentId: unknown, rawPage: unknown, rawPageSize: unknown) {
        if (typeof productDocumentId !== 'string' || !productDocumentId) throw new NotFoundError('Product not found');
        const page = Number(rawPage ?? 1);
        const pageSize = Number(rawPageSize ?? 5);
        if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 20) {
            invalid('Invalid review pagination');
        }
        const filters = {product: {documentId: productDocumentId}};
        const [reviews, count] = await Promise.all([
            strapi.documents(uid as any).findMany({
            filters: {product: {documentId: productDocumentId}},
            fields: ['message', 'authorName', 'createdAt'],
            populate: {image: {fields: ['url']}},
            sort: ['createdAt:desc'],
            start: (page - 1) * pageSize,
            limit: pageSize,
            }),
            strapi.documents(uid as any).count({filters}),
        ]);
        return {count, reviews: reviews.map(reviewView), pagination: {page, pageSize, pageCount: Math.ceil(count / pageSize)}};
    },

    async submit(productDocumentId: unknown, userId: number, rawMessage: unknown, input: unknown) {
        if (typeof productDocumentId !== 'string' || !productDocumentId) throw new NotFoundError('Product not found');
        const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
        if (!message || message.length > 2000) invalid('Review text must be between 1 and 2,000 characters');
        const product = await strapi.documents('api::product.product').findOne({
            documentId: productDocumentId,
            status: 'published',
            filters: {isActive: true, archivedAt: {$null: true}},
            fields: ['name'],
        });
        if (!product) throw new NotFoundError('Product not found');
        const user = await strapi.db.query('plugin::users-permissions.user').findOne({
            where: {id: userId},
            select: ['username']
        });
        if (!user) throw new NotFoundError('User not found');
        const profile = await strapi.documents('api::customer-profile.customer-profile').findFirst({
            filters: {user: {id: userId}}, fields: ['displayName', 'firstName', 'lastName'],
        });
        const authorName = String(profile?.displayName || [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || user.username).trim().slice(0, 100);
        const image = input ? await this.uploadImage(input) : null;
        let created: any;
        try {
            created = await strapi.documents(uid as any).create({
                data: {
                    message,
                    authorName,
                    product: product.documentId,
                    author: userId, ...(image ? {image: image.id} : {})
                }
            } as any);
            const review = await strapi.documents(uid as any).findOne({
                documentId: created.documentId,
                fields: ['message', 'authorName', 'createdAt'],
                populate: {image: {fields: ['url']}}
            });
            return reviewView(review);
        } catch (error) {
            if (image) await strapi.plugin('upload').service('upload').remove(image);
            throw error;
        }
    },

    async uploadImage(input: unknown) {
        const file = input as Record<string, unknown>;
        if (typeof file?.filepath !== 'string' || typeof file.size !== 'number' || file.size < 1 || file.size > 5 * 1024 * 1024) {
            invalid('Choose one JPG, PNG or WebP image no larger than 5 MB');
        }
        let encoded: Buffer;
        try {
            const decoder = sharp(await readFile(file.filepath as string), {
                limitInputPixels: 25_000_000,
                failOn: 'error'
            });
            const metadata = await decoder.metadata();
            if (!['jpeg', 'png', 'webp'].includes(metadata.format ?? '') || (metadata.pages ?? 1) > 1) throw new Error('Unsupported image');
            encoded = await decoder.rotate().resize(1600, 1600, {
                fit: 'inside',
                withoutEnlargement: true
            }).webp({quality: 85}).toBuffer();
        } catch {
            return invalid('Choose a valid JPG, PNG or WebP image (up to 25 megapixels)');
        }
        const directory = await mkdtemp(path.join(tmpdir(), 'product-review-'));
        try {
            const filepath = path.join(directory, 'review.webp');
            await writeFile(filepath, encoded);
            const [uploaded] = await strapi.plugin('upload').service('upload').upload({
                data: {fileInfo: {name: 'Product review image', alternativeText: 'Product review image'}},
                files: {filepath, originalFilename: 'review.webp', mimetype: 'image/webp', size: encoded.length},
            });
            return uploaded;
        } finally {
            await rm(directory, {recursive: true, force: true});
        }
    },
}));
