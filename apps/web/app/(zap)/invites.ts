// The addresses in what someone typed or pasted, such as "Asha Rao <asha@example.com>, bala@example.com".
// Something that is no address stays in the list, and the API says what is wrong with it.
export const addresses = (text: string): string[] => [
  ...new Set(
    text
      .split(/[,;\n]+/)
      .flatMap((part) => /<([^<>]+)>/.exec(part)?.[1] ?? part.split(/\s+/))
      .map((one) => one.trim().toLowerCase())
      .filter(Boolean),
  ),
]
