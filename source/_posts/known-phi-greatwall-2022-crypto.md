---
title: 给了 φ 就等于给了钥匙，而 DSA 又复用了同一个 k —— 第二届长城杯 · known_phi 题解
date: 2026-12-08 15:20:00
tags:
  - CTF
  - Crypto
  - RSA
  - DSA
  - 数论
categories:
  - CTF
description: 四个 256 位素数相乘的 n，看起来没法分解；但它把 φ 一起给了。更巧的是两处签名用了同一个随机数 k。一道题同时踩中「已知 φ 分解」和「DSA 复用 k」两个经典坑。
---

> **Crypto · 多素数 RSA + DSA 签名 · 按解题时的思路顺序复盘**
>
> 题目入口：`known_phi.zip` → `task.py`（源码 + 注释里的输出数据）
>
> 最终 flag：`flag{ea16de7-1981-11ed-b58f}`
>
> 解题链：已知 φ 分解 n → 还原被签名的两条消息 → 复用 k 解出 DSA 私钥

这题的题面其实已经把答案写在一半了——名字叫 `known_phi`，而 `phi` 真的就明晃晃打印在源码注释里。剩下的一半藏在 `sign(m, k, ...)` 那个只生成一次的 `k` 上。

## 先看它到底给了什么

源码不复杂，去掉干扰后核心就这几行：

```python
def sign(m, k, x, p, q, g):
    hm = bytes_to_long(sha256(m).digest())
    r = pow(g, k, p) % q
    s = (hm + x*r) * inverse(k, q) % q
    return r, s

n, phi, n_factors = gen(256)          # n = p*q*r*s，四个 256 位素数
n_factors = sorted(n_factors)
m1 = long_to_bytes(n_factors[0] + n_factors[3])
m2 = long_to_bytes(n_factors[1] + n_factors[2])

key = DSA.generate(2048)
assert q > x                          # x = bytes_to_long(flag)
k = random.randint(1, q-1)            # ← 只生成了一次
r1, s1 = sign(m1, k, x, p, q, g)
r2, s2 = sign(m2, k, x, p, q, g)
```

三个观察：

1. `n` 是 1024 位、由四个 256 位素数乘起来的。单看 `n` 基本没救——256 位因子约 77 位十进制，ECM 常规资源下根本摸不到。
2. `phi` 给了。**这是一把钥匙**，多素数也不例外。
3. 两次签名共用同一个 `k`，所以注释里 `r1` 和 `r2` 是同一个数。这不是巧合，是漏洞。

## 为什么给了 φ 就等于给了钥匙

以前做两素数 RSA 时，已知 `phi` 的解法是背下来的：`p + q = n - phi + 1`，然后解一元二次方程。所以第一次看到「四个素数」时我愣了一下——这个公式没法用了。

但其实那条公式只是特例。真正起作用的不是 `p+q`，而是我们能造出 **λ(n) 的一个倍数**：

```
d = e⁻¹ mod φ        ⟹   e·d − 1 ≡ 0 (mod φ)
                     ⟹   e·d − 1 是 λ(n) 的倍数
```

只要手里有 λ(n) 的倍数，就有标准的分解流程：把它写成 `2^t · u`（`u` 为奇数），随机取 `a`，先算 `a^u`，再反复平方。总有一次会撞上「`y ≡ 1 (mod n)`，而上一轮的 `x` 既不是 `1` 也不是 `n−1`」——这时 `gcd(x−1, n)` 就是一个非平凡因子。

拆出来的两块可能还是合数，但对子模数来说，`e·d−1` 仍然是它 φ 的倍数，所以**同一个 `d` 可以一路用到拆干净**，不需要重新算。本题 `e·d − 1 = 2^9 · u`，四个因子都稳定解得出来，拼起来验算 `p·q·r·s == n` 成立。

这一步给我的教训是：别背公式，记结论背后的「为什么能用」。公式会随参数个数失效，原理不会。

## 那两个被注释掉的 m 是什么

```python
m1 = long_to_bytes(n_factors[0] + n_factors[3])   # 最小 + 最大
m2 = long_to_bytes(n_factors[1] + n_factors[2])   # 中间两个
```

`n_factors` 排过序，所以顺序是确定的。四个因子按大小排好后，第 1 个配第 4 个、第 2 个配第 3 个，这个配对方式没有歧义。

有个小细节值得留意：`long_to_bytes` 用的是**最小字节编码**，不补零。本题两条消息都是 33 字节、首字节 `0x01`，所以直接转就行；但如果哪次和刚好是 31 字节，手动补了个前导零，哈希就对不上了。这种地方不看一眼实现很容易翻车。

## 真正致命的是 k

DSA 的签名式子是：

```
s = (h + x·r) · k⁻¹ mod q
```

两条消息、**同一个** `k`，于是 `r` 也相同。两式相减，`x` 直接消掉：

```
s1 − s2 = (h1 − h2) · k⁻¹ mod q
⟹  k = (h1 − h2) · (s1 − s2)⁻¹ mod q
```

拿到 `k` 就回到任意一条式子：

```
x = (s1·k − h1) · r⁻¹ mod q
```

而源码里 `x = bytes_to_long(flag)`，私钥本身就是 flag。`assert q > x` 也不是随便写的——它保证了 flag 能塞进模数里，顺带说明作者就打算让你这么拿。

顺带说一句，题面有个小笔误：`s1` 被 `print` 了两次，`r2` 的值其实就是 `r1`。不影响解题，只要确认两次签名的 `r` 相同就够了。

## 完整脚本

依赖只有 pycryptodome，判素用的自带小素数试除 + Miller-Rabin，不需要 sympy：

```python
# -*- coding: utf-8 -*-
"""第二届长城杯 - Crypto - known_phi"""
from math import gcd
from random import randrange
from hashlib import sha256
from Crypto.Util.number import long_to_bytes, inverse

n = 104228256293611313959676852310116852553951496121352860038971098657350022997841589403091722735802150153734050783858816709247647536393314564077002364012463220999962114186339228164032217361145009468516448617173972835797623658266515762201804936729547278758839604969469770650218191574897316410254695420895895051693
phi = 104228256293611313959676852310116852553951496121352860038971098657350022997837434645707418205268240995284026522165519145773852565112344453740579163420312890001524537570675468046604347184376661743552799809753709321949095844960227307733389258381950812717245522599433727311919405966404418872873961877021696812800
q = 24513014442114004234202354110477737650785387286781126308169912007819
s1 = 764450933738974696530033347966845551587903750431946039815672438603
r1 = 8881880595434882344509893789458546908449907797285477983407324325035
r2 = 8881880595434882344509893789458546908449907797285477983407324325035
s2 = 22099482232399385060035569388467035727015978742301259782677969649659
e = 65537


def is_prime(x, rounds=24):
    if x < 2:
        return False
    for p in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37):
        if x % p == 0:
            return x == p
    d, s = x - 1, 0
    while d % 2 == 0:
        d //= 2
        s += 1
    for _ in range(rounds):
        a = randrange(2, x - 1)
        y = pow(a, d, x)
        if y in (1, x - 1):
            continue
        for _ in range(s - 1):
            y = pow(y, 2, x)
            if y == x - 1:
                break
        else:
            return False
    return True


def factor_with_phi(N, phi):
    """e*d-1 是 lambda(N) 的倍数，用它找非平凡平方根拆解 N"""
    d = inverse(e, phi)
    k, t, u = e * d - 1, 0, e * d - 1
    while u % 2 == 0:
        u //= 2
        t += 1
    out, stack = [], [N]
    while stack:
        cur = stack.pop()
        if cur == 1:
            continue
        if is_prime(cur):
            out.append(cur)
            continue
        f = None
        for _ in range(200):
            a = randrange(2, cur - 1)
            x = pow(a, u, cur)
            if x in (1, cur - 1):
                continue
            for _ in range(t):
                y = pow(x, 2, cur)
                if y == 1:
                    g = gcd(x - 1, cur)
                    if 1 < g < cur:
                        f = g
                    break
                if y == cur - 1:
                    break
                x = y
            if f:
                break
        if f is None:
            raise RuntimeError("分解失败，重跑一次")
        stack.extend([f, cur // f])
    return sorted(out)


# Step 1
primes = factor_with_phi(n, phi)
assert len(primes) == 4 and primes[0] * primes[1] * primes[2] * primes[3] == n

# Step 2
m1 = long_to_bytes(primes[0] + primes[3])
m2 = long_to_bytes(primes[1] + primes[2])
h1 = int.from_bytes(sha256(m1).digest(), "big")
h2 = int.from_bytes(sha256(m2).digest(), "big")

# Step 3
assert r1 == r2
kk = (h1 - h2) * inverse(s1 - s2, q) % q
x = (s1 * kk - h1) * inverse(r1, q) % q

assert (h1 + x * r1) * inverse(kk, q) % q == s1
assert (h2 + x * r2) * inverse(kk, q) % q == s2
print(long_to_bytes(x).decode())
```

跑出来是这样：

```
[+] n 分解为 4 个素数:
    87835491118288540715995802690214012778910595141140880257454164067662889225787 (256 bit)
    92128261871628241975522014503893089775204276818952562864868068434189077323911 (256 bit)
    112949642503320513342506215562619543574731838853984060837858943255064878544009 (256 bit)
    114034877389817517986186253205403596431234414440955842208884285396147740113161 (256 bit)
[+] m1 = 01be4e945d1e376d8a35a349b96c8fe01315ac7fe11378475057739055273c8744
[+] m2 = 01c565fb02c6c695b5f1b6d6fd9c09a0a7705bcc533d130c27f59c287a6c769510
[+] 两条签名均验证通过
[FLAG] flag{ea16de7-1981-11ed-b58f}
```

最后那两行 `assert` 是我给自己加的保险：**用恢复出来的 `(k, x)` 重新算一遍两条签名，和题面给的值比**。只有一模一样才算解对，不然很可能只是碰上了一个凑巧的数。

## 这题让我记住的两件事

**第一，公式是特例，原理才是通法。** 四素数一摆出来，`p+q = n−φ+1` 立刻失效，但「λ 的倍数 → 找非平凡平方根」这条路对所有素数个数都成立。

**第二，密码题里最贵的错误通常只有两三行。** 这题的四素数、2048 位 DSA 参数看着都很唬人，实际致命点只是 `k` 少生成了一次。真实协议里这类问题的名字叫 nonce reuse，ECDSA/DSA 上出过不少实际事故。

至于 flag 本身——`flag{ea16de7-1981-11ed-b58f}`——私钥就是它的那一刻，这题就已经结束了。
