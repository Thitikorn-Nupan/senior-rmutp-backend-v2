export default ({env}: {env: any}) => ({
    secretKey: env('STRIPE_SECRET_KEY'),
    publicKey: env('STRIPE_PUBLIC_KEY')
});
