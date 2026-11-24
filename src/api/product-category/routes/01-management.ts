const config = {policies: ['global::management-api-token']};

export default {
    routes: [
        {method: 'GET', path: '/management/categories', handler: 'management.manageList', config},
        {method: 'POST', path: '/management/categories', handler: 'management.manageSave', config},
        {method: 'PUT', path: '/management/categories/:documentId', handler: 'management.manageSave', config},
        {method: 'DELETE', path: '/management/categories/:documentId', handler: 'management.manageDelete', config},
    ],
};
