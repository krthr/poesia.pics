# Edge template syntax

## Declaration

Edge templates are `.edge` files built from two primitives:

```edge
{{ expression }}   {{-- evaluate a JavaScript expression --}}
@tag(args)         {{-- invoke a tag --}}
```

A template is plain markup (HTML, or anything else) with these two constructs embedded. Templates render on the server to a string — there is no client-side reactivity.

## Rule discipline

- This is the complete built-in syntax needed to author Edge v6 templates. Edge is not Blade, Handlebars, Twig, Nunjucks, or JSX — do not carry their tag names, helpers, or delimiters across. If a construct is not listed here, it does not exist in the language.
- AdonisJS and Edge plugins register **additional** tags and globals (`@vite`, `@can`, `@flashMessage`, `route`, `flashMessages`, …). Those are not built-in syntax — they are documented in `<harness>/frontend.md`. Do not invent them and do not assume one exists.
- A tag occupies its own line, with nothing else on it. Mix text and `{{ }}` freely on other lines.
- Close every block tag with `@end` — `@if … @end`, `@each … @end`, `@component … @end`. `@end` closes any block; do not reach for `@endif` / `@endfor` / `@endwhile`-style closers carried over from other template languages.
- Auto-close a block tag that takes no children by prefixing `@!` — `@!component(...)` instead of `@component(...) @end`.
- Append `~` to a tag to swallow the newline it would otherwise emit — `@let(x = 1)~`.
- Any valid JavaScript expression is allowed inside `{{ }}` and tag arguments, including `await`.

The cross-engine and cross-paradigm habits the rules above target tend to take the shapes below. Each `❌ wrong` block is a real mistake agents make in `.edge` files; the `✅ right` block is its Edge equivalent.

**JSX / React syntax in template markup.** Edge has no JSX, no `className`, no event-binding props, no single-brace `{ expr }` interpolation, no capitalized JSX components, no namespaced motion / framer wrappers, no React Fragments. Component invocation goes through `@!component(...)` or the components-as-tag form.

```edge
{{-- ❌ wrong --}}
<motion.div className="card" onClick={() => handle()}>
  <h2>{post.title}</h2>
  {posts.map(post => <Card key={post.id} title={post.title} />)}
  <>
    <p>Footer one</p>
    <p>Footer two</p>
  </>
</motion.div>

{{-- ✅ right --}}
<div class="card" onclick="handle()">
  <h2>{{ post.title }}</h2>
  @each(post in posts)
    @!card({ title: post.title })
  @end
  <p>Footer one</p>
  <p>Footer two</p>
</div>
```

**Writing a JS module instead of an Edge template.** A `.edge` file is a template, not a JavaScript module — no `import`, no `export`, no `function` declarations. Data comes from the controller's render state; for an inline helper, use `@let` with an arrow function.

```edge
{{-- ❌ wrong --}}
import User from '#models/user'

function formatName(user) {
  return user.firstName + ' ' + user.lastName
}

export default function PostsIndex({ posts }) {
  return <ul>{posts.map(p => <li>{p.title}</li>)}</ul>
}

{{-- ✅ right --}}
@let(formatName = (user) => user.firstName + ' ' + user.lastName)

<ul>
  @each(post in posts)
    <li>{{ post.title }} — by {{ formatName(post.author) }}</li>
  @end
</ul>
```

**A tag sharing a line with inline content.** Every tag occupies its own line. Mix text and `{{ }}` freely on other lines, never on a tag line.

```edge
{{-- ❌ wrong --}}
@if(user) <p>Hello {{ user.name }}</p> @end

@each(post in posts) <li>{{ post.title }}</li> @end

{{-- ✅ right --}}
@if(user)
  <p>Hello {{ user.name }}</p>
@end

@each(post in posts)
  <li>{{ post.title }}</li>
@end
```

**Closers and delimiters from other template languages.** Edge has no Twig `{% %}` blocks, no Handlebars `{{#x}}{{/x}}` blocks, no Blade-style specific `@endif` / `@endeach` / `@endfor` closers. Every block closes with `@end`.

```edge
{{-- ❌ wrong --}}
@if(user)
  <p>Hi</p>
@endif

{% if user %}<p>Hi</p>{% endif %}

{{#each posts}}<li>{{title}}</li>{{/each}}

{{-- ✅ right --}}
@if(user)
  <p>Hi</p>
@end

@each(post in posts)
  <li>{{ post.title }}</li>
@end
```

**Slot rendering without `await`, or with double braces.** `$slots.<name>()` returns a Promise of pre-rendered HTML — drop the `await` and Edge stringifies the Promise into `[object Promise]`; use `{{ }}` instead of `{{{ }}}` and Edge escapes the HTML inside.

```edge
{{-- ❌ wrong — missing await renders [object Promise] --}}
<div>{{{ $slots.main() }}}</div>

{{-- ❌ wrong — double braces escape the slot's HTML --}}
<div>{{ await $slots.main() }}</div>

{{-- ✅ right --}}
<div>{{{ await $slots.main() }}}</div>
```

## Interpolation and escaping

- `{{ expression }}` — evaluate, **HTML-escape** the result, write to output. The default for every dynamic value.
- `{{{ expression }}}` — evaluate, write **raw** (unescaped). Only for trusted HTML.
- `{{-- comment --}}` — comment; never rendered. May span multiple lines.
- `@{{ expression }}` — output a literal `{{ expression }}`; tells Edge to skip it (for client frameworks sharing the delimiter).
- Multi-line expression: keep both `{{` and `}}` each on their own line; the expression spans between them.
- Output is stringified with `String(result)`. Arrays become comma-joined — call `.join(...)` for any other separator.

## Conditionals

- `@if(expr)` / `@elseif(expr)` / `@else` / `@end` — conditional blocks; `expr` is any JS expression.
- `@unless(expr)` / `@end` — renders the body when `expr` is falsy. Equivalent to `@if(!expr)`.
- Inline branching uses the JS ternary inside `{{ }}` — `{{ hasError ? 'error' : '' }}`.

## Loops

- `@each(item in collection)` / `@end` — iterate an array or object (`for…of` semantics).
- `@each((item, index) in array)` — array form with the index.
- `@each((value, key) in object)` — object form with the key.
- `@each(…) @else @end` — the `@else` branch renders when the collection is empty, `undefined`, or `null`.

## Inline variables

- `@let(name = expr)` — declare a template variable; `expr` is any JS expression (`await` allowed). Block-scoped like a JS `let`.
- `@assign(name = expr)` — reassign a variable already declared with `@let`.

## Partials

A partial is a template fragment pulled into another template. It inherits the **full state** of the parent, including `@let` variables.

- `@include('path/to/partial')` — inline a partial. Path is relative to the views root, without the `.edge` extension.
- `@includeIf(condition, 'path/to/partial')` — include only when `condition` is truthy.

## Components

- `@component('path', props?)` / `@end` — render a component template. `props` is an object. The body between the tags becomes the `main` slot.
- `@!component('path', props?)` — self-closing form, no slot body.
- Components-as-tags: any file under the `components/` directory is callable directly as a tag. The filename maps to the tag name:
  - `button.edge` → `@button`
  - `tool_tip.edge` → `@toolTip`
  - `form/input.edge` → `@form.input`
  - `modal/index.edge` → `@modal`
- Inside a component, each prop is available both as a top-level variable (`{{ title }}`) and via the `$props` object.

```edge
{{-- resources/views/components/button.edge — `type` is a top-level variable --}}
<button type="{{ type || 'button' }}">{{{ await $slots.main() }}}</button>
```

```edge
{{-- the explicit form and the components-as-tag form are equivalent --}}
@!component('components/button', { type: 'submit' })
@!button({ type: 'submit' })

{{-- with body content (becomes the main slot) --}}
@button({ type: 'submit' })
  <span>Save</span>
@end
```

## The `$props` object

Available only inside a component template.

- `$props.get('key')` — value of a single prop.
- `$props.has('key')` — whether a prop was passed.
- `$props.only(['a', 'b'])` — a new props object with only those keys.
- `$props.except(['a', 'b'])` — a new props object without those keys.
- `$props.merge({ … })` — merge default values; passed props win. `class` values concatenate rather than overwrite.
- `$props.mergeIf(condition, { … })` / `$props.mergeUnless(condition, { … })` — conditional merge.
- `$props.toAttrs()` — serialize props to an HTML attribute string. Chain it after `merge` / `only` / `except`.

**Defaults with a class array.** `merge` provides defaults the consumer can override; the `class` key is treated specially — array values concatenate instead of overwriting.

```edge
{{-- resources/views/components/button.edge --}}
<button {{
  $props.merge({
    type: 'button',
    class: ['btn', 'btn-primary'],
  }).toAttrs()
}}>
  {{{ await $slots.main() }}}
</button>
```

```edge
{{-- consumer --}}
@button({ type: 'submit', class: ['btn-lg', 'rounded'] })
  Save
@end
```

Renders `<button type="submit" class="btn btn-primary btn-lg rounded">Save</button>` — the passed `type` wins over the default `button`; classes concatenate.

**Conditional merge, with a prop stripped from the output.** `mergeIf` adds keys only when the condition is truthy; `except` removes a prop (here, a flag that is not a real HTML attribute) before serializing.

```edge
{{-- resources/views/components/input.edge --}}
<input {{
  $props
    .except(['hasError'])
    .merge({ type: 'text', class: ['input'] })
    .mergeIf(hasError, { class: ['input-error'], 'aria-invalid': 'true' })
    .toAttrs()
}} />
```

```edge
{{-- consumer --}}
@!input({ name: 'email', hasError: true })
```

Renders `<input type="text" class="input input-error" aria-invalid="true" name="email" />`. Without `.except(['hasError'])`, the flag would leak into the output as `hasError="true"`.

## Slots

`$slots` is available **inside a component template** — the component reads slot content from it. `@slot('name')` is used **by the consumer** when invoking the component — it provides the content the component will render. The two never appear in the same file.

- `$slots.main()` — content placed between the component's opening and closing tags, **outside** any `@slot('name')` block.
- `$slots.<name>()` — content from a `@slot('<name>') … @end` block at the call site. `$slots.<name>` is `undefined` when the slot was not provided — guard with `@if($slots.<name>)`.
- Render slot output with triple braces and `await` — `{{{ await $slots.main() }}}`.
- A component passes data into a slot by calling it with an object — `$slots.header({ size })`. The consumer receives it as `@slot('header', scope)` and reads `{{ scope.size }}`.
- Slot bodies see the **consumer's** template state, not the component's internal `@let` variables.

```edge
{{-- resources/views/components/card.edge — the component --}}
<article {{ $props.toAttrs() }}>
  @if($slots.header)
    <header>{{{ await $slots.header() }}}</header>
  @end
  <div class="body">{{{ await $slots.main() }}}</div>
</article>
```

```edge
{{-- a page consuming the card — `@card` is the components-as-tag form --}}
@card({ class: 'shadow-lg' })
  @slot('header')
    <h2>Hello</h2>
  @end

  {{-- bare content between @card() and @end is the main slot --}}
  <p>Body content.</p>
@end
```

## Provide and inject

A parent component shares state with its descendants without threading props through every layer. The parent **injects** an object; descendants read it through `$context`. Descendants typically run for their side effects — mutating the injected object — so the parent can use the resulting data after the slot has executed.

- `@inject(object)` — a component shares state with its descendant components. Call it before reading slot output.
- `$context` — descendant components read injected state from here (`$context.<key>`).
- `@eval(expression)` — run an expression for its side effect without writing output. Use `@eval(await $slots.main())` to execute descendants before reading what they injected.

```edge
{{-- resources/views/components/tabs/index.edge — parent injects, runs the slot, then reads --}}
@let(state = { items: [] })
@inject({ tabs: state })
@eval(await $slots.main())

<nav>
  @each(item in state.items)
    <a href="#{{ item.id }}">{{ item.label }}</a>
  @end
</nav>
```

```edge
{{-- resources/views/components/tabs/tab.edge — descendant reads $context --}}
@eval($context.tabs.items.push({ id, label }))
```

```edge
{{-- consumer — tabs/index.edge is @tabs, tabs/tab.edge is @tabs.tab --}}
@tabs()
  @!tabs.tab({ id: 'one', label: 'One' })
  @!tabs.tab({ id: 'two', label: 'Two' })
@end
```

## Stacks

A stack is a named placeholder other templates push content into — typically for scripts or styles a component needs in the layout `<head>`. The placeholder is declared by the **host template** (commonly a layout); any template rendered during the same response can push to it from anywhere. Edge collects every push and writes them all at the placeholder's location, regardless of which template ran first.

- `@stack('name')` — declare the placeholder. Each name must be unique within a render.
- `@pushTo('name') … @end` — append content to the stack.
- `@pushOnceTo('name') … @end` — append once, even if the pushing template renders multiple times.
- `@pushToTop('name') … @end` — prepend instead of append.
- `@pushOnceToTop('name') … @end` — prepend, once.

```edge
{{-- resources/views/components/layout.edge — declares the stack --}}
<html>
  <head>
    <title>My App</title>
    @stack('scripts')
  </head>
  <body>{{{ await $slots.main() }}}</body>
</html>
```

```edge
{{-- resources/views/components/modal.edge — pushes once regardless of how often it renders --}}
<dialog>…</dialog>
@pushOnceTo('scripts')
  <script src="/js/modal.js"></script>
@end
```

```edge
{{-- a page using the modal twice — the script tag still appears once --}}
@layout()
  @!modal({ id: 'first' })
  @!modal({ id: 'second' })
@end
```

## Bundled helpers

Globally available in every template.

- `html.escape(value)` — escape HTML entities in a string.
- `html.safe(value)` — mark a string as safe HTML so it renders raw inside `{{ }}`.
- `html.classNames([…])` — build a class string from strings and `{ 'class-name': condition }` objects.
- `html.attrs({ … })` — serialize an object to an HTML attribute string; `false` / `null` / `undefined` values drop the attribute.
- `nl2br(value)` — convert newlines to `<br />` tags. Returns HTML — render with `{{{ }}}`.
- `truncate(value, length, options?)` — shorten a string. `options`: `completeWords`, `suffix`.
- `excerpt(value, length, options?)` — like `truncate`, but strips HTML tags first.
- `inspect(value)` — pretty-print a value as HTML for debugging.
- Case converters, each taking a string: `camelCase`, `snakeCase`, `dashCase`, `pascalCase`, `capitalCase`, `sentenceCase`, `dotCase`, `noCase`, `titleCase`.
