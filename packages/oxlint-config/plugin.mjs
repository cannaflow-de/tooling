import noInlineTransitionAll from './rules/no-inline-transition-all.mjs';

// oxlint has no built-in no-restricted-syntax; this mirrors ESLint's rule and
// reports every AST node matching one of the configured selectors.
const noRestrictedSyntax = {
    meta: {
        type: 'suggestion',
        schema: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    selector: {type: 'string'},
                    message: {type: 'string'},
                },
                required: ['selector', 'message'],
                additionalProperties: false,
            },
            uniqueItems: true,
            minItems: 1,
        },
        messages: {restrictedSyntax: '{{message}}'},
    },
    create(context) {
        return Object.fromEntries(
            context.options.map(({selector, message}) => [
                selector,
                (node) => {
                    context.report({
                        node,
                        messageId: 'restrictedSyntax',
                        data: {message},
                    });
                },
            ]),
        );
    },
};

export default {
    meta: {name: 'cannaflow'},
    rules: {
        'no-inline-transition-all': noInlineTransitionAll,
        'no-restricted-syntax': noRestrictedSyntax,
    },
};
