# Защита main

Участник с правом Write может слить свой или чужой PR при выполнении двух активных правил.

| Правило | Требования | Исключения |
|---|---|---|
| [main-integrity](https://github.com/asteroids-developers/asteroids/rules/24071336) | PR, успешный `ci` от GitHub Actions, актуальная база, разрешённые обсуждения; запрет удаления и force push | Нет |
| [main-review](https://github.com/asteroids-developers/asteroids/rules/24071338) | Одно актуальное одобрение другого участника с Write, сброс при изменении diff | Только KalininVD, только при слиянии PR |

CODEOWNERS запрашивает ревью у команды `seminar-reviewers`, когда PR готов
к ревью.

Собственные PR KalininVD можно сливать после успешного CI, используя персональное
исключение только из правила ревью.

GitHub выдаёт право обхода пользователю, выполняющему слияние, а не автору PR.
Поэтому технически KalininVD может обойти ревью и чужого PR. Правила
этого проекта разрешают применять исключение только к его собственным PR.
Обойти `main-integrity` это исключение не позволяет.

Используется squash merge. CI проверяет PR и каждый push в main.
После успешной проверки main отдельная задача публикует сборку в GitHub Pages.
Права `pages: write` и `id-token: write` нужны только этой задаче.

Настройки можно прочитать командой:

```sh
gh api repos/asteroids-developers/asteroids/rulesets
```

Документация GitHub:
[правила](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets),
[CODEOWNERS](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).
