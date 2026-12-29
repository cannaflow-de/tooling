// Shared ESTree/TSESTree helpers for generic oxlint rules.

export const getPropertyKeyName = (keyNode, computed) => {
    if (!keyNode) return undefined;
    if (keyNode.type === 'Literal' && typeof keyNode.value === 'string') {
        return keyNode.value;
    }
    if (
        keyNode.type === 'TemplateLiteral' &&
        keyNode.expressions.length === 0 &&
        keyNode.quasis.length === 1
    ) {
        return keyNode.quasis[0].value.cooked;
    }
    if (!computed && keyNode.type === 'Identifier') return keyNode.name;
    return undefined;
};

export const collectStaticStringNodes = (
    node,
    {includeDynamicTemplates = false} = {},
    results = [],
) => {
    if (!node) return results;
    if (node.type === 'Literal' && typeof node.value === 'string') {
        results.push({node, value: node.value});
        return results;
    }
    if (node.type === 'TemplateLiteral') {
        if (
            node.expressions.length === 0 &&
            node.quasis.length === 1 &&
            typeof node.quasis[0].value.cooked === 'string'
        ) {
            results.push({node, value: node.quasis[0].value.cooked});
            return results;
        }
        if (includeDynamicTemplates) {
            for (const quasi of node.quasis) {
                if (
                    typeof quasi.value.cooked === 'string' &&
                    quasi.value.cooked
                ) {
                    results.push({node: quasi, value: quasi.value.cooked});
                }
            }
            for (const expr of node.expressions) {
                collectStaticStringNodes(
                    expr,
                    {includeDynamicTemplates},
                    results,
                );
            }
        }
        return results;
    }
    if (node.type === 'JSXExpressionContainer') {
        return collectStaticStringNodes(
            node.expression,
            {includeDynamicTemplates},
            results,
        );
    }
    if (node.type === 'ConditionalExpression') {
        collectStaticStringNodes(
            node.consequent,
            {includeDynamicTemplates},
            results,
        );
        collectStaticStringNodes(
            node.alternate,
            {includeDynamicTemplates},
            results,
        );
        return results;
    }
    if (node.type === 'LogicalExpression') {
        if (node.operator !== '&&') {
            collectStaticStringNodes(
                node.left,
                {includeDynamicTemplates},
                results,
            );
        }
        collectStaticStringNodes(
            node.right,
            {includeDynamicTemplates},
            results,
        );
        return results;
    }
    return results;
};
