import {collectStaticStringNodes, getPropertyKeyName} from './ast-utils.mjs';

const TRANSITION_ALL_RE = /(?:^|[\s,])all(?=$|[\s,])/i;

/** @type {import('eslint').Rule.RuleModule} */
export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Disallow `transition: "all ..."` and `transitionProperty: "all"` in JSX inline styles and style objects.',
        },
        schema: [],
        messages: {
            noInlineTransitionAll:
                'Avoid `{{prop}}: "{{value}}"` — list only the specific CSS properties you animate (e.g. `transform, opacity, background-color`).',
        },
    },
    create(context) {
        return {
            Property(prop) {
                const keyName = getPropertyKeyName(prop.key, prop.computed);
                if (
                    keyName !== 'transition' &&
                    keyName !== 'transitionProperty' &&
                    keyName !== 'transition-property'
                ) {
                    return;
                }
                for (const {node, value} of collectStaticStringNodes(
                    prop.value,
                    {includeDynamicTemplates: true},
                )) {
                    if (TRANSITION_ALL_RE.test(value)) {
                        context.report({
                            node,
                            messageId: 'noInlineTransitionAll',
                            data: {prop: keyName, value: value.trim()},
                        });
                    }
                }
            },
        };
    },
};
