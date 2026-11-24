import type {Core} from '@strapi/strapi';
import {errors} from '@strapi/utils';
import {randomUUID} from 'node:crypto';

function invalid(message: string): never {
    throw new errors.ValidationError(message);
}

function record(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Invalid fragrance category data');
    return value as Record<string, unknown>;
}

function text(value: unknown, label: string, maxLength: number, required = true): string {
    if (typeof value !== 'string' || value.trim().length > maxLength || (required && !value.trim())) invalid(`Invalid ${label}`);
    return value.trim();
}

function integer(value: unknown, label: string): number {
    if (!Number.isSafeInteger(value) || Number(value) < 0 || Number(value) > 999999) invalid(`Invalid ${label}`);
    return Number(value);
}

export default ({strapi}: { strapi: Core.Strapi }) => {
    const categories = strapi.documents('api::product-category.product-category');
    const products = strapi.documents('api::product.product');
    const categoryTable = () => strapi.db.metadata.get('api::product-category.product-category').tableName;

    const summary = async (category: any) => ({
        documentId: category.documentId,
        name: category.name,
        description: category.description ?? '',
        sortOrder: category.sortOrder,
        isActive: category.isActive,
        productCount: await products.count({
            status: 'draft',
            filters: {archivedAt: {$null: true}, categories: {documentId: category.documentId}},
        }),
    });

    return {
        async list() {
            const data = await categories.findMany({
                status: 'draft', fields: ['name', 'description', 'sortOrder', 'isActive'],
                sort: ['sortOrder:asc', 'name:asc'], limit: 500,
            });
            return {data: await Promise.all(data.map(summary))};
        },

        async save(documentId: string | undefined, input: unknown) {
            const data = record(input);
            const name = text(data.name, 'name', 120);
            const description = text(data.description ?? '', 'description', 20000, false);
            const sortOrder = integer(data.sortOrder ?? 0, 'sort order');
            if (typeof data.isActive !== 'boolean') invalid('Invalid category status');

            const saved = documentId
                ? await categories.update({documentId, data: {name, description, sortOrder, isActive: data.isActive}})
                : await categories.create({
                    data: {
                        name, description, sortOrder, isActive: data.isActive,
                        // Keep established slugs (male, female, unisex) stable while
                        // making newly created names safely unique.
                        slug: `fragrance-${randomUUID()}`,
                    }
                });
            if (!saved) throw new Error('Unable to save fragrance category');
            await categories.publish({documentId: saved.documentId});
            return summary(await categories.findOne({documentId: saved.documentId, status: 'draft'}));
        },

        async remove(documentId: string) {
            return strapi.db.transaction(async ({trx}) => {
                await trx(categoryTable()).where({document_id: documentId}).orderBy('id').forUpdate().select('id');
                const category = await categories.findOne({documentId, status: 'draft'});
                if (!category) throw new errors.NotFoundError('Fragrance category not found');
                const productCount = await products.count({
                    status: 'draft', filters: {archivedAt: {$null: true}, categories: {documentId}},
                });
                if (productCount) invalid('This fragrance category still contains perfumes. Move or delete those perfumes before deleting the category.');
                await categories.delete({documentId});
            });
        },
    };
};
