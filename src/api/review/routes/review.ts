export default {
    routes: [
        {method: 'GET', path: '/catalog/products/:documentId/reviews', handler: 'review.list', config: {auth: false}},
        {method: 'POST', path: '/catalog/products/:documentId/reviews', handler: 'review.create', config: {}},
    ],
};
