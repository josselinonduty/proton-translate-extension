/** Proton's policy, unchanged but for who may frame the page: this extension. */
export const allowFramingBy = (policy: string, origin: string): string =>
    [
        ...policy
            .split(';')
            .map((directive) => directive.trim())
            .filter((directive) => directive && !/^frame-ancestors(\s|$)/i.test(directive)),
        `frame-ancestors ${origin}`,
    ].join('; ');
