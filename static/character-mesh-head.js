(() => {
  'use strict';

  const skinColors = Object.freeze({
    fair: '#e0a484', tawny: '#c08461', brown: '#9d6546', deep: '#694036',
    ash: '#92978e', moss: '#7e925d', crimson: '#a65550', azure: '#648f9d',
    porcelain: '#bdcacf', plum: '#8f6090', gold: '#bb8546',
  });
  const hairColors = {
    night: '#252630', chestnut: '#563629', straw: '#bc985a', copper: '#a8523b',
    silver: '#838d94', white: '#c1cbd1', indigo: '#37346b', jade: '#295d56', rose: '#a7546b',
  };
  const eyeColors = {
    hazel: '#9c9657', amber: '#cc9e52', blue: '#78b6c9', green: '#7eae73',
    silver: '#b8c4ca', violet: '#b28ac7', red: '#dd756e', white: '#d8ddd6', mismatched: '#cda05c',
  };
  const streakColors = {crimson: '#d34851', silver: '#d4d8e0', gold: '#d9a348', teal: '#44a6a5'};
  const stages = {child: [.85,1.12,.78], teen: [.95,1.05,.91], adult: [1,1,1], elder: [1.04,.88,1.06]};
  const partAngles = {left: .64, center: 0, right: -.64, natural: -.38};
  // Profiles remain in skull-local space as the character grows or turns.
  const noses = {
    // ridge bend, tip offset, bridge height, tip height, tip projection, wingspan
    straight: [0, 0, .023, -.055, .064, .051],
    aquiline: [0, 0, .058, -.087, .097, .049],
    button: [0, 0, .017, -.032, .053, .043],
    broad: [0, 0, .023, -.055, .056, .080],
    crooked: [-.021, .036, .049, -.068, .084, .056],
  };
  const lids = {
    // half-width, upper and lower opening, outer-corner lift
    almond: [.059, .028, .018, .010], hooded: [.065, .010, .018, .002],
    round: [.054, .039, .030, .001], upturned: [.064, .026, .018, .029],
  };
  const proportions = {
    heart: [1.05, .81, .94], oval: [1, .98, 1.03], square: [1.04, 1.23, .98],
    angular: [.96, .90, 1.06], round: [1.10, 1.08, .87], long: [.93, .97, 1.15],
  };
  // Begin Blender surfaces
  const humanCage = [
    [-3070,60,-1460,1510,1510,1510,1510,1510,1510,1510,1510,1510,1510,1508,1505,1502,1500,1498,1495,1490,1485,1480,1475,1471],
    [-3041,331,-1183,1674,1673,1673,1671,1668,1664,1658,1652,1644,1635,1624,1610,1595,1577,1557,1531,1502,1476,1451,1430,1409],
    [-2990,594,-916,1828,1828,1827,1824,1819,1811,1802,1790,1777,1760,1741,1718,1690,1658,1619,1572,1520,1467,1415,1366,1320],
    [-2899,842,-660,1965,1965,1963,1959,1953,1945,1934,1920,1903,1882,1857,1825,1786,1740,1684,1618,1541,1456,1364,1270,1186],
    [-2773,1080,-387,2070,2070,2068,2065,2058,2049,2036,2021,2002,1979,1949,1909,1860,1801,1731,1647,1546,1426,1291,1147,1022],
    [-2624,1310,-72,2133,2132,2131,2127,2120,2110,2095,2077,2056,2029,1995,1949,1892,1822,1739,1640,1517,1368,1195,1010,849],
    [-2468,1512,261,2150,2150,2148,2144,2138,2127,2112,2093,2069,2040,2002,1951,1887,1810,1719,1609,1473,1303,1101,878,681],
    [-2322,1665,577,2129,2129,2127,2123,2117,2108,2096,2078,2055,2025,1984,1929,1861,1780,1685,1573,1434,1257,1033,770,532],
    [-2187,1774,856,2100,2100,2099,2096,2091,2084,2073,2058,2036,2004,1960,1903,1832,1748,1652,1540,1402,1220,981,687,413],
    [-2061,1848,1082,2095,2094,2094,2092,2087,2081,2070,2054,2030,1995,1948,1887,1813,1727,1628,1514,1370,1182,933,624,334],
    [-1943,1899,1249,2117,2117,2116,2114,2109,2100,2086,2066,2038,1998,1946,1882,1805,1715,1612,1492,1342,1147,892,580,287],
    [-1831,1939,1360,2159,2159,2158,2154,2146,2133,2115,2088,2053,2008,1952,1883,1802,1708,1600,1473,1318,1119,864,554,261],
    [-1727,1972,1440,2197,2197,2196,2190,2180,2164,2141,2109,2069,2021,1961,1888,1802,1703,1591,1459,1300,1100,846,538,246],
    [-1632,2000,1514,2210,2211,2210,2205,2194,2177,2153,2120,2079,2030,1969,1893,1803,1701,1585,1451,1289,1086,831,525,232],
    [-1547,2023,1587,2215,2216,2217,2211,2200,2182,2158,2125,2085,2036,1975,1897,1804,1699,1581,1445,1281,1075,817,511,219],
    [-1468,2045,1659,2228,2231,2231,2222,2207,2188,2163,2130,2089,2040,1978,1900,1807,1701,1580,1440,1271,1061,801,497,206],
    [-1380,2068,1733,2233,2235,2236,2225,2207,2187,2163,2131,2091,2041,1980,1903,1812,1705,1581,1436,1261,1045,783,480,191],
    [-1267,2095,1812,2210,2213,2215,2206,2190,2172,2151,2124,2088,2041,1981,1908,1819,1712,1585,1433,1249,1026,761,462,177],
    [-1138,2128,1890,2179,2183,2186,2181,2171,2157,2139,2116,2085,2042,1987,1918,1832,1726,1594,1433,1239,1009,742,445,162],
    [-1007,2164,1960,2162,2165,2169,2170,2166,2155,2138,2117,2088,2049,1998,1935,1853,1746,1609,1438,1235,998,728,433,149],
    [-887,2204,2020,2155,2157,2162,2167,2167,2159,2143,2122,2095,2059,2014,1957,1879,1772,1630,1452,1239,995,721,424,140],
    [-788,2243,2069,2152,2153,2157,2162,2164,2158,2145,2126,2101,2071,2032,1981,1907,1801,1658,1474,1253,999,716,418,134],
    [-705,2281,2109,2151,2151,2153,2156,2158,2154,2144,2127,2105,2080,2048,2003,1934,1831,1688,1501,1272,1007,716,415,131],
    [-630,2318,2139,2150,2150,2151,2152,2153,2149,2140,2124,2105,2086,2060,2020,1956,1858,1716,1526,1290,1017,719,413,127],
    [-555,2353,2161,2150,2150,2150,2150,2148,2143,2134,2119,2103,2088,2068,2034,1976,1883,1745,1554,1314,1033,726,414,122],
    [-472,2387,2175,2150,2150,2149,2147,2143,2136,2126,2112,2098,2086,2072,2045,1995,1909,1777,1591,1350,1059,738,415,116],
    [-373,2420,2187,2152,2151,2149,2144,2137,2127,2115,2101,2089,2080,2070,2050,2009,1932,1809,1631,1392,1091,756,419,112],
    [-253,2450,2200,2157,2155,2149,2140,2128,2115,2100,2085,2073,2066,2060,2047,2014,1947,1834,1665,1429,1123,777,427,110],
    [-120,2470,2214,2163,2159,2149,2136,2120,2102,2082,2064,2050,2043,2038,2029,2002,1942,1837,1676,1445,1138,787,431,107],
    [16,2474,2225,2168,2164,2151,2134,2113,2090,2065,2041,2021,2010,2004,1996,1970,1911,1808,1652,1426,1123,775,422,101],
    [160,2463,2234,2172,2167,2153,2132,2106,2078,2047,2015,1988,1972,1963,1954,1927,1866,1761,1603,1379,1084,746,404,92],
    [314,2442,2240,2175,2168,2151,2127,2099,2066,2030,1991,1958,1938,1926,1916,1888,1825,1714,1547,1319,1032,711,384,82],
    [463,2419,2244,2179,2171,2153,2128,2098,2063,2025,1984,1949,1926,1912,1899,1868,1801,1681,1500,1264,986,680,367,73],
    [593,2403,2245,2187,2180,2163,2139,2111,2080,2046,2008,1975,1952,1936,1917,1879,1803,1673,1479,1234,957,659,354,66],
    [713,2394,2245,2203,2199,2186,2166,2143,2119,2092,2062,2034,2014,1995,1970,1922,1834,1691,1485,1230,947,649,346,61],
    [835,2387,2245,2231,2228,2220,2206,2190,2174,2156,2136,2115,2097,2076,2043,1985,1886,1731,1511,1244,950,645,341,58],
    [958,2377,2239,2256,2254,2250,2241,2231,2222,2211,2198,2183,2165,2141,2102,2035,1926,1761,1531,1254,951,640,336,55],
    [1081,2362,2225,2261,2261,2259,2253,2246,2240,2232,2220,2205,2186,2157,2112,2039,1923,1752,1519,1240,936,626,326,50],
    [1213,2343,2207,2245,2245,2243,2239,2233,2226,2217,2203,2185,2160,2125,2074,1994,1871,1697,1468,1198,905,604,313,44],
    [1367,2321,2189,2207,2207,2205,2201,2195,2186,2173,2155,2131,2099,2057,1998,1910,1778,1603,1384,1133,859,576,297,36],
    [1565,2290,2161,2153,2152,2150,2145,2137,2124,2107,2085,2055,2015,1963,1894,1798,1661,1488,1283,1053,801,539,277,27],
    [1820,2239,2114,2086,2085,2081,2075,2064,2047,2026,2000,1965,1917,1855,1776,1673,1539,1374,1183,969,736,494,251,17],
    [2103,2161,2052,2006,2004,2000,1992,1979,1960,1936,1906,1867,1813,1744,1658,1553,1425,1272,1092,891,674,450,224,5],
    [2383,2047,1977,1908,1906,1902,1894,1880,1861,1836,1804,1762,1707,1637,1550,1447,1325,1182,1013,825,623,413,201,-8],
    [2653,1889,1870,1774,1774,1770,1763,1750,1732,1708,1675,1633,1580,1513,1432,1335,1221,1086,930,757,571,376,175,-22],
    [2911,1679,1708,1590,1590,1587,1580,1568,1552,1530,1499,1461,1412,1353,1280,1192,1088,966,825,669,503,327,145,-36],
    [3147,1414,1479,1348,1348,1345,1339,1328,1314,1295,1270,1237,1196,1145,1083,1008,918,813,692,558,416,266,109,-47],
    [3345,1102,1180,1049,1049,1047,1041,1033,1022,1006,986,961,929,889,839,779,709,627,531,425,313,195,71,-52],
    [3485,759,832,717,716,715,711,705,697,686,673,655,632,604,569,528,479,423,355,281,204,122,36,-49],
    [3553,406,461,375,374,374,372,369,364,359,352,342,329,313,294,273,247,216,180,140,98,54,8,-37],
    [3580,50,80,30,30,30,30,30,30,30,30,28,25,22,20,18,15,10,5,0,-5,-10,-15,-20],
  ];
  const nasalKey = [
    [17,1,1,0,0,0,0,0,0,0],
    [18,3,2,1,1,0,0,0,0,0],
    [19,13,12,9,7,4,2,1,0,0],
    [20,56,51,41,34,27,17,9,3,1],
    [21,150,138,115,99,82,54,26,10,3],
    [22,287,265,223,189,152,100,49,18,6],
    [23,445,413,346,284,217,140,70,28,8],
    [24,574,535,448,353,257,161,81,32,9],
    [25,633,590,492,375,258,154,74,28,8],
    [26,625,583,480,353,228,126,56,20,5],
    [27,570,529,429,302,181,91,36,11,3],
    [28,499,461,366,246,136,61,21,5,1],
    [29,436,399,313,204,106,44,13,1,0],
    [30,377,344,266,172,89,36,11,1,0],
    [31,316,287,220,143,74,31,9,1,0],
    [32,258,234,177,115,62,27,8,1,0],
    [33,208,188,143,94,51,23,7,1,0],
    [34,160,145,111,73,39,16,5,1,0],
    [35,106,97,74,49,26,11,3,0,0],
    [36,56,52,39,27,15,6,2,0,0],
    [37,25,22,16,11,7,3,1,0,0],
    [38,7,6,5,3,2,1,0,0,0],
    [39,1,1,1,1,0,0,0,0,0],
  ];
  const dragonCage = [
    [-2860,69,-1570,1660,1660,1660,1660,1660,1660,1660,1660,1660,1660,1658,1655,1650,1645,1642,1640,1638,1635,1630,1625,1620],
    [-2814,544,-1069,2242,2242,2240,2237,2232,2227,2221,2212,2203,2192,2177,2155,2127,2094,2052,1997,1925,1835,1727,1609,1506],
    [-2735,1004,-550,2745,2745,2743,2737,2729,2720,2708,2691,2670,2646,2614,2569,2510,2438,2346,2229,2082,1903,1702,1496,1322],
    [-2600,1431,-6,3111,3110,3108,3103,3094,3083,3066,3041,3008,2968,2913,2836,2735,2607,2450,2259,2029,1762,1485,1234,1032],
    [-2435,1777,507,3360,3360,3358,3353,3344,3331,3311,3282,3241,3188,3112,3002,2855,2670,2446,2187,1886,1549,1219,942,728],
    [-2269,2003,931,3530,3529,3527,3521,3512,3498,3478,3448,3407,3349,3260,3125,2942,2712,2441,2134,1790,1417,1057,751,510],
    [-2100,2131,1238,3637,3636,3634,3627,3617,3603,3585,3558,3520,3464,3371,3222,3019,2764,2464,2125,1754,1363,983,647,374],
    [-1922,2192,1420,3693,3693,3690,3683,3673,3661,3645,3622,3588,3534,3444,3298,3093,2832,2517,2154,1756,1344,945,588,296],
    [-1757,2212,1519,3710,3710,3707,3700,3691,3680,3666,3646,3615,3565,3479,3342,3148,2893,2574,2192,1769,1336,921,553,254],
    [-1626,2213,1581,3701,3701,3699,3694,3686,3676,3663,3644,3614,3565,3482,3353,3169,2926,2609,2214,1772,1323,900,531,234],
    [-1532,2210,1625,3702,3701,3700,3695,3689,3679,3666,3647,3616,3566,3484,3358,3182,2947,2633,2229,1774,1316,889,521,224],
    [-1464,2214,1664,3741,3741,3739,3735,3729,3720,3706,3686,3653,3600,3516,3389,3213,2978,2663,2253,1791,1329,898,524,221],
    [-1393,2220,1710,3817,3816,3815,3810,3804,3794,3780,3758,3723,3668,3581,3449,3266,3023,2699,2286,1823,1360,924,538,223],
    [-1289,2224,1769,3912,3912,3910,3904,3897,3887,3871,3848,3811,3756,3666,3526,3330,3071,2738,2324,1867,1406,964,564,232],
    [-1147,2232,1834,3993,3992,3989,3983,3974,3963,3947,3921,3881,3821,3725,3575,3367,3097,2761,2358,1917,1465,1020,603,250],
    [-974,2251,1896,4025,4024,4020,4014,4005,3993,3975,3946,3898,3824,3712,3552,3340,3074,2752,2378,1967,1535,1093,657,281],
    [-798,2283,1953,4011,4009,4004,3997,3988,3974,3952,3916,3854,3755,3618,3446,3239,2992,2704,2377,2013,1615,1182,726,320],
    [-643,2330,2004,3953,3951,3944,3935,3922,3905,3877,3830,3745,3610,3442,3260,3065,2852,2616,2351,2049,1698,1281,802,362],
    [-503,2394,2047,3842,3839,3831,3817,3797,3769,3726,3659,3547,3382,3193,3013,2842,2671,2492,2293,2056,1757,1363,871,403],
    [-372,2471,2078,3668,3665,3655,3634,3602,3555,3486,3388,3251,3075,2892,2735,2599,2472,2343,2200,2018,1766,1401,914,438],
    [-253,2541,2103,3444,3441,3427,3400,3354,3288,3196,3073,2924,2757,2601,2477,2377,2287,2196,2090,1941,1717,1377,912,451],
    [-150,2585,2124,3193,3188,3171,3137,3082,3005,2902,2775,2636,2498,2376,2282,2208,2142,2070,1975,1832,1610,1283,853,427],
    [-48,2592,2148,2956,2950,2930,2891,2829,2745,2640,2521,2402,2297,2211,2142,2085,2030,1959,1853,1692,1457,1140,751,370],
    [68,2563,2174,2772,2766,2744,2700,2632,2542,2436,2325,2224,2145,2085,2038,1993,1940,1857,1722,1530,1282,978,629,289],
    [205,2515,2200,2638,2632,2609,2562,2491,2397,2293,2192,2106,2047,2006,1975,1939,1881,1778,1612,1391,1131,836,517,210],
    [360,2469,2219,2545,2539,2515,2467,2397,2308,2214,2126,2056,2012,1985,1964,1930,1863,1743,1556,1316,1044,749,444,152],
    [513,2440,2232,2489,2484,2465,2424,2365,2291,2212,2138,2080,2043,2022,2004,1967,1890,1755,1555,1303,1018,714,407,119],
    [649,2434,2239,2466,2465,2457,2435,2399,2350,2291,2229,2175,2138,2113,2089,2044,1957,1812,1600,1335,1035,717,399,104],
    [782,2439,2240,2451,2454,2459,2459,2450,2430,2396,2352,2306,2269,2238,2204,2148,2049,1892,1667,1387,1073,739,405,98],
    [926,2440,2234,2419,2426,2441,2456,2468,2472,2466,2450,2426,2398,2364,2320,2251,2140,1969,1727,1431,1105,761,414,95],
    [1077,2430,2222,2372,2380,2399,2421,2442,2461,2475,2482,2478,2460,2426,2373,2293,2174,1996,1744,1441,1113,767,413,89],
    [1222,2406,2206,2317,2324,2340,2358,2378,2398,2415,2425,2424,2408,2372,2312,2226,2107,1935,1692,1399,1081,744,397,78],
    [1347,2372,2191,2261,2265,2275,2286,2297,2309,2316,2317,2308,2287,2247,2182,2093,1975,1810,1584,1311,1013,695,367,63],
    [1451,2337,2179,2208,2210,2214,2217,2220,2220,2216,2205,2185,2156,2111,2044,1950,1824,1657,1444,1194,919,627,328,47],
    [1593,2295,2158,2152,2152,2152,2149,2144,2134,2120,2099,2071,2032,1979,1908,1809,1675,1505,1302,1072,821,556,287,31],
    [1823,2239,2113,2086,2085,2081,2075,2065,2049,2028,2001,1967,1919,1857,1778,1675,1541,1376,1185,971,739,496,253,17],
    [2103,2161,2052,2006,2004,2000,1992,1979,1960,1936,1906,1867,1813,1744,1658,1553,1425,1272,1092,891,674,450,224,5],
    [2383,2047,1977,1908,1906,1902,1894,1880,1861,1836,1804,1762,1707,1637,1550,1447,1325,1182,1013,825,623,413,201,-8],
    [2653,1889,1870,1774,1774,1770,1763,1750,1732,1708,1675,1633,1580,1513,1432,1335,1221,1086,930,757,571,376,175,-22],
    [2911,1679,1708,1590,1590,1587,1580,1568,1552,1530,1499,1461,1412,1353,1280,1192,1088,966,825,669,503,327,145,-36],
    [3147,1414,1479,1348,1348,1345,1339,1328,1314,1295,1270,1237,1196,1145,1083,1008,918,813,692,558,416,266,109,-47],
    [3345,1102,1180,1049,1049,1047,1041,1033,1022,1006,986,961,929,889,839,779,709,627,531,425,313,195,71,-52],
    [3485,759,832,717,716,715,711,705,697,686,673,655,632,604,569,528,479,423,355,281,204,122,36,-49],
    [3553,406,461,375,374,374,372,369,364,359,352,342,329,313,294,273,247,216,180,140,98,54,8,-37],
    [3580,50,80,30,30,30,30,30,30,30,30,28,25,22,20,18,15,10,5,0,-5,-10,-15,-20],
  ];
  // End Blender surfaces
  const sides = [-1, 1];
  const helmetBrow = .156;
  const select = (palette, option, fallback) => Object.hasOwn(palette, option) ? palette[option] : palette[fallback];
  const blend = (from, to, amount) => from + (to - from) * amount;
  const shift = (point, x, y, z) => [point[0] + x, point[1] + y, point[2] + z];
  const between = (a, b, amount) => a.map((value, axis) => blend(value, b[axis], amount));
  const bounded = (value) => Math.min(1, Math.max(0, value));
  // The sampled half-sections run from the bridge to the ear. Use the same
  // vertices for the facial surface, feature attachments and profile view.
  const fractions = [0,.043,.086,.129,.173,.217,.265,.320,.382,.445,.512,
    .580,.65,.715,.779,.84,.893,.935,.970,.991,1];
  const bridge = new Map(nasalKey.map(([row,...z]) => [row,z]));
  function indexBelow(rows, y) {
    let lo = 0, hi = rows.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (rows[m][0] > y) hi = m;
      else lo = m;
    }
    const t = bounded((y-rows[lo][0]) / (rows[hi][0]-rows[lo][0]));
    return [lo, t];
  }

  function landmarks(visual) {
    const [faceWidth, chinWidth, faceHeight] = select(proportions, visual.face, 'oval');
    const [chin,,growth] = select(stages,visual.life_stage,'adult');
    const [bend,offset,ridge,tipY,reach,wing] = select(noses,visual.nose_shape,'straight');
    const dragon = visual.race === 'dragonborn';
    const orc = visual.race === 'half-orc', dwarf = visual.race === 'dwarf';
    const elf = visual.race === 'elf';
    const width = faceWidth * (dragon ? 1.055 : orc ? 1.10 : dwarf ? 1.058 : elf ? .973 : 1);
    const jaw = dragon ? blend(width,chinWidth,.45) : chinWidth * (orc ? 1.15 : dwarf ? 1.11 : elf ? .93 : 1);
    const youth = visual.life_stage === 'child' ? 1 : visual.life_stage === 'teen' ? .43 : 0;
    const height = faceHeight * (1 - .07*youth) * (dwarf ? .94 : 1);
    const level = y => y * height * (y < 0 ? chin : 1);
    const rings = [];
    const curve = (t) => Math.exp(-t*t);
    function nasalDepth(x, y) {
      const along = bounded((y-tipY)/.095);
      const shiftX = blend(offset * bounded((y-tipY+.043)/.044),bend,along);
      const u = Math.abs(x-shiftX) / (.010 * blend(wing/.051, .96, along));
      if (u >= 9 || y < tipY-.054 || y > .115) return 0;
      const h = y < tipY ? y-tipY-.055 : blend(-.055,.115,(y-tipY)/(.115-tipY));
      const [row,t] = indexBelow(humanCage, h*10000);
      const i = Math.floor(u);
      const sample = z => z ? blend(z[i],z[i+1]||0,u-i) : 0;
      const depth = blend(sample(bridge.get(row)),sample(bridge.get(row+1)),t);
      return depth * growth * blend(reach/.064,.75+ridge/.092,along)/10000;
    }
    const sculpt = (dragon ? dragonCage : humanCage).map(([yy,ww,bb,...z]) => {
      const y = yy/10000, worldY = level(y), back = bb/10000;
      const span = blend(width,jaw,bounded((-y-.058)/.18));
      const w = ww/10000*span;
      const rim = z[20]/10000;
      rings.push([worldY,w,z[0]/10000,back]);
      const front = (side,i) => {
        const x = side*w*fractions[i], u = x/width;
        const cheek = .011*youth*curve((Math.abs(u)-.14)/.085)*curve((y+.064)/.074);
        const brow = orc ? .023*curve((y-.10)/.047)*curve((Math.abs(u)-.103)/.108) : 0;
        const lip = orc ? .031*curve((y+.205)/.089)*curve(u/.17) : 0;
        if (dragon) {
          const snout = bounded((z[i]/10000-.221)/.18)*bounded((.047-y)/.106);
          const extent = (reach-.064)*1.6 + (wing-.051)*.4 - youth*.063;
          return [x,worldY,z[i]/10000+snout*(extent+offset*u+(ridge-.023)*curve((y+.038)/.058))];
        }
        return [x,worldY,z[i]/10000+nasalDepth(u,y)+cheek+brow+lip];
      };
      const loop = fractions.map((_,i) => front(1,i));
      for (let i=1;i<32;i++) {
        const a = Math.PI*i/32;
        loop.push([w*Math.cos(a),worldY,rim-(back+rim)*Math.sin(a)]);
      }
      for (let i=20;i>0;i--) loop.push(front(-1,i));
      return loop;
    });
    const sectionAt = y => {
      const [i,t] = indexBelow(rings,y);
      return between(rings[i],rings[i+1],t);
    };
    function pin(x, y, rise = .004) {
      const py = level(y), px = x*width;
      const [row,t] = indexBelow(rings,py);
      function zAt(loop) {
        let lo=0, hi=20;
        const at = i => loop[px < 0 && i ? loop.length-i : i];
        while (hi-lo>1) {
          const m = (lo+hi)>>1;
          if (Math.abs(at(m)[0])>Math.abs(px)) hi=m;
          else lo=m;
        }
        const a=at(lo), b=at(hi);
        return blend(a[2],b[2],bounded((px-a[0])/(b[0]-a[0])));
      }
      return [px,py,blend(zAt(sculpt[row]),zAt(sculpt[row+1]),t)+rise];
    }
    return {rings,sculpt,width,height,pin,sectionAt,dragon};
  }

  function ears(studio, parent, form, lineage, skin) {
    const pointed = ['elf', 'gnome', 'half-orc', 'tiefling'].includes(lineage);
    const outer = studio.material(skin);
    const inset = studio.material(studio.mix(studio.darken(skin, .26), '#a15a6b', .08));
    for (const side of sides) {
      const outerX = side * form.sectionAt(-.037*form.height)[1] * .948;
      const center = [outerX, -.040 * form.height, .011];
      if (pointed) {
        // Sweep the helix back from a root seated in the temple.
        const reach = ['elf','gnome'].includes(lineage) ? .139 : .091;
        const guide = [[-.032,-.043,.026,.016],[.001,-.026,.057,.038],
          [.029,-.009,.066,.042],[.061,.022,.060,.035],
          [.085,.046,.041,.025],[.10,.069,.020,.014],[.139,.102,.002,.002]];
        const point = ([d,y,r,b],s,c) =>
          [outerX+side*d*reach/.139,center[1]+(y+r*s)*form.height,.027-.83*d+b*c];
        const loops = guide.map(k=>Array.from({length:16},(_,j)=>
          point(k,-side*Math.sin(j*Math.PI/8),Math.cos(j*Math.PI/8))));
        studio.loft(parent,loops,outer);
        const insetRows=[-.60,0,.62].map(s=>guide.slice(1,-1).map(k=>point(k,s,Math.sqrt(1-s*s)+.10)));
        if (side<0) insetRows.reverse();
        studio.patch(parent,insetRows,inset);
        studio.line(parent,guide.slice(1,-1).map(k=>point(k,.42,1.03)),.005,outer);
      } else {
        // The helix narrows toward the lobe. The inset opens towards the temple.
        const ear = studio.group(parent, center, [-.11, side * .38, -side * .14]);
        studio.shell(ear, [[-.087,.009,.008,.010],[-.076,.031,.027,.024],[-.051,.042,.037,.033],
          [-.016,.052,.043,.043],[.034,.063,.048,.043],[.070,.054,.039,.038],
          [.091,.028,.024,.025],[.094,.004,.004,.006]], outer, 20);
        const earPin = (x,y,z) => [side*x,y,z];
        const fold = [[-.018,.034,.045],[.009,.057,.045],[.033,.046,.039],
          [.037,.021,.039],[.020,-.002,.044],[.006,-.026,.042],[-.014,-.023,.042]];
        studio.panel(ear, fold.map(p => earPin(...p)), inset, .006);
        studio.line(ear, [[-.009,-.032,.045],[.011,-.006,.050],[.014,.012,.049],[.026,.029,.046]]
          .map(p => earPin(...p)), .004, outer);
      }
    }
  }

  function horns(studio, parent, lineage) {
    if (!['dragonborn', 'tiefling'].includes(lineage)) return;
    if (lineage === 'dragonborn') {
      const horn = studio.material('#955534','matte',true);
      const ring = studio.material('#cd8c48');
      for (const side of sides) {
        const guide=[[.149,.25,-.053,.089],[.20,.323,-.094,.082],[.252,.367,-.154,.067],
          [.305,.386,-.220,.047],[.356,.375,-.288,.024],[.391,.351,-.35,.002]];
        const rows=guide.map(([x,y,z,r],j)=>Array.from({length:16},(_,i)=>{
          const a=i*Math.PI/8,b=.71-.25*j;
          return [side*(x-r*Math.sin(b)*Math.cos(a)),y+r*Math.cos(b)*Math.cos(a),
            z+side*r*Math.sin(a)];
        }));
        studio.loft(parent,rows,horn);
        for (const row of rows.slice(1,4)) studio.line(parent,[...row,row[0]],.004,ring);
      }
      return;
    }
    const material = studio.material(lineage === 'tiefling' ? '#5b4c52' : '#8e7e83', 'matte', true);
    const widths = [.066, .048, .028, .003];
    for (const side of sides) {
      const stations = [[side * .142, .287, -.037], [side * .209, .348, -.070],
        [side * .253, .436, -.105], [side * .225, .504, -.124]];
      for (let i = 0; i < stations.length - 1; i += 1) {
        studio.rod(parent, stations[i], stations[i + 1], widths[i], widths[i + 1], material);
        if (i > 0) studio.ellipsoid(parent, stations[i], Array(3).fill(widths[i]), material);
      }
    }
  }

  function facePlanes(studio, parent, pin, visual, skin) {
    const shadow = studio.material(studio.mix(studio.darken(skin, .10), '#845a72', .055));
    const cheek = studio.material(studio.mix(skin, '#a96657', .11));
    const light = studio.material(studio.lighten(skin, .065));
    const aged = visual.life_stage === 'elder';
    for (const side of sides) {
      // Short patches follow the convex cheek. The narrow ends taper into the skin.
      const stroke = (stations, pigment) => {
        const rows = [0, 1].map((top) => stations.map(([x, y, thickness]) =>
          pin(side * x, y + top * thickness, .0045)));
        if (side < 0) rows.forEach((row) => row.reverse());
        studio.patch(parent, rows, pigment);
      };
      stroke([[.056,-.010,.001], [.097,-.028,.011], [.147,-.033,.017],
        [.180,-.014,.011], [.198,.007,.001]], shadow);
      stroke([[.084,-.055,.001], [.117,-.061,.012], [.158,-.048,.016],
        [.185,-.032,.009], [.203,-.023,.001]], side < 0 ? light : cheek);
      if (aged) {
        const crease = studio.material(studio.mix(studio.darken(skin,.25),'#503548',.08));
        stroke([[.057,.014,.001],[.087,-.006,.004],[.118,-.012,.007],[.149,-.005,.005],[.168,.002,.001]], crease);
        stroke([[.169,.045,.001],[.185,.046,.005],[.201,.055,.002]], crease);
        stroke([[.164,.021,.001],[.183,.009,.005],[.198,.006,.001]], crease);
        stroke([[.059,-.106,.001], [.077,-.122,.007], [.088,-.143,.006], [.094,-.164,.001]], shadow);
        stroke([[.155,.018,.001], [.174,.030,.004], [.197,.032,.001]], shadow);
      }
    }
  }

  function eyes(studio, parent, pin, visual, hair, dark, skin) {
    const [span, top, bottom, lift] = select(lids, visual.eye_shape, 'almond');
    const dragon = visual.race === 'dragonborn';
    const tilt = dragon ? .018+lift*.34 : lift;
    const hooded = visual.eye_shape === 'hooded';
    const [, aperture] = select(stages, visual.life_stage, 'adult');
    const brow = studio.material(studio.mix(studio.darken(hair, .43), studio.darken(skin, .62), .35));
    const fold = studio.material(studio.darken(skin, hooded ? .17 : .10));
    const white = studio.material(dragon ? '#e5b969' : '#ece1d2');
    for (const side of sides) {
      const center = side * .109;
      const middle = dragon ? .046 : .053;
      // Sclera, iris, pupil and lash share the same aperture and rounded surface.
      const limits = (x) => {
        const t = Math.max(-1, Math.min(1, (x - center) / span));
        const curve = Math.cos(t * Math.PI / 2);
        const line = middle + side * t * tilt;
        return [line - bottom * aperture * curve, line + top * aperture * curve];
      };
      const socket = (x, y, layer = 0) => pin(x, y, .007 + layer +
        .014 * Math.max(0, 1 - ((x - center) / span) ** 2 - ((y - middle) / .056) ** 2));
      const strip = (left, right, edges, material, layer) => {
        const rows = [0, .5, 1].map((v) => Array.from({length: 15}, (_, i) => {
          const x = blend(left, right, i / 14);
          const [low, high] = edges(x);
          return socket(x, blend(low, high, v), layer);
        }));
        studio.patch(parent, rows, material);
      };
      // The outer loops of the eyelids sink into the skin, sharing the inner
      // rim with the sclera even when a narrower aperture is selected.
      for (const upper of [false,true]) {
        const rings = [0,.27,.60,1].map(f => Array.from({length:21},(_,i)=>{
          const t=(i-10)/10, x=center+span*t;
          const y=limits(x)[upper ? 1:0], sideY=upper?1:-1;
          const rim=socket(x,y,-.003);
          const outer=pin(x+span*.17*t, y+sideY*(.010+.022*(1-t*t)), -.002);
          return shift(between(rim,outer,f),0,0,.002*Math.sin(f*Math.PI)*(1-t*t));
        }));
        studio.patch(parent,upper ? rings : rings.reverse(),studio.material(skin));
      }
      strip(center - span, center + span, limits, white, 0);
      const irisX = center + .003;
      const irisY = middle + (hooded ? .003 : 0);
      const disk = (rx, ry, color, layer) => strip(irisX - rx, irisX + rx, (x) => {
        const [low, high] = limits(x);
        const chord = ry * Math.sqrt(Math.max(.0001, 1 - ((x - irisX) / rx) ** 2));
        return [Math.max(low, irisY - chord), Math.min(high, irisY + chord)];
      }, studio.material(color), layer);
      const iris = visual.eyes === 'mismatched' && side > 0 ? '#83beca' : select(eyeColors, visual.eyes, 'hazel');
      disk(.026, .030, studio.darken(iris, .53), .0018);
      disk(.021, .026, iris, .0034);
      disk(dragon ? .006 : .010, dragon ? .027 : .020, '#211c27', .0050);
      const catchY = Math.min(irisY + .008, limits(irisX - .006)[1] - .005);
      studio.ellipsoid(parent, socket(irisX - .006, catchY, .007), [.005, .004, .002],
        studio.material('#ffeecf', 'unlit'));
      const border = (upper, thickness, layer, surface) => strip(center - span, center + span, (x) => {
        const [low, high] = limits(x);
        const u = (x - center) / span;
        const width = thickness * (.20 + .80 * Math.cos(u * 1.14));
        return upper ? [high - .001, high + width] : [low - width, low + .001];
      }, surface, layer);
      border(true, hooded ? .012 : .007, .008, dark);
      border(false, .003, .006, dark);
      strip(center - span * .90, center + span * .95, (x) => {
        const high = limits(x)[1], t = Math.max(0, 1 - ((x - center) / span) ** 2);
        const y = high + (hooded ? .012 : .010) + .005 * t;
        return [y, y + (hooded ? .008 : .004) * t];
      }, fold, -.004);

      // Brow stations run from the nose toward the temple. Each side of the
      // skeptical pair has its own arch, height and inclination.
      if (dragon) {
        const shelf = [[.037,.063],[.070,.086],[.118,.11],[.166,.118],[.214,.093]];
        const rows = [0,.48,1].map(t=>shelf.map(([x,y],i)=>{
          const arch = Math.sin(i*Math.PI/4);
          if (visual.brow_shape==='straight') y=blend(y,.089,.70);
          if (visual.brow_shape==='arched') y+=.023*arch;
          if (visual.brow_shape==='skeptical') y+=side>0 ? .012+.014*arch : -.006;
          return pin(side*x,y+.039*t,.001+Math.sin(t*Math.PI)*.019*arch);
        }));
        if(side<0) rows.forEach(row=>row.reverse());
        studio.patch(parent,rows,studio.material(studio.lighten(skin,.105)));
        continue;
      }
      const shape = visual.brow_shape;
      const lifted = shape === 'skeptical' && side > 0;
      const arch = shape === 'straight' ? .003 : shape === 'arched' || lifted ? .037 : .017;
      const height = .104 + (lifted ? .026 : shape === 'skeptical' ? -.007 : 0);
      const thick = shape === 'straight' ? .026 : lifted ? .020 : .022;
      const stations = [[-.059, 0, .55], [-.039, .005, 1], [.005, arch * .72, .92],
        [.030, arch, .68], [.067, .005, .09]];
      const rows = [-.20, .80].map((v) => stations.map(([offset, rise, weight]) =>
        pin(center + side * offset, height + rise + thick * v * weight, .014)));
      if (side < 0) rows.forEach((row) => row.reverse());
      studio.patch(parent, rows, brow);
    }
  }

  function noseAndMouth(studio, parent, pin, skin, dark, visual) {
    const [,offset,,tipY,,wing] = select(noses, visual.nose_shape, 'straight');
    // Ink recessed nostrils and a small tip plane directly on the nasal key.
    for (const side of sides) {
      const rows = [-1,1].map(edge => Array.from({length:9},(_,i)=>{
        const t = (i-4)/4;
        return pin(offset*.72+side*wing*.57+t*wing*.23,
          tipY-.011+side*t*.003+edge*.005*Math.sqrt(1-t*t),.0028);
      }));
      studio.patch(parent,rows,dark);
    }
    const gleam=studio.material(studio.lighten(skin,.085));
    const highlight=[0,1].map(v=>[-1,-.5,0,.5,1].map(t=>
      pin(offset*.86+t*.013,tipY+.011+v*.007*(1-t*t),.0022)));
    studio.patch(parent,highlight,gleam);
    const upperLip = studio.material(studio.mix(studio.darken(skin,.20), '#994757', .16));
    const lowerLip = studio.material(studio.mix(skin, '#a05761', .18));
    const lips = [[-.092,-.145,.001,.001],[-.053,-.158,.013,.011],[-.023,-.159,.020,.018],
      [0,-.156,.011,.020],[.022,-.156,.019,.018],[.054,-.155,.012,.011],[.092,-.140,.001,.001]];
    if (visual.life_stage === 'elder') {
      for (const i of [0,6]) lips[i][1] -= .009;
    }
    const seam = lips.map(([x,y]) => pin(x,y,.014));
    const lipSurface = (upper) => [0,.52,1].map(v => lips.map(([x,y,peak,depth]) => {
      const t = upper ? v : 1-v, volume = Math.max(0,1 - Math.abs(x)/.086);
      return pin(x, y + (upper ? peak : -depth)*t, .005+.009*(1-t)+.010*volume*Math.sin(Math.PI*t));
    }));
    studio.patch(parent,lipSurface(true),upperLip);
    studio.patch(parent,lipSurface(false),lowerLip);
    studio.line(parent,seam,.0027,dark);
    if (visual.race === 'half-orc') {
      const ivory = studio.material('#e1d5b5');
      for (const side of sides) {
        studio.rod(parent, pin(side * .065, -.164, .013), pin(side * .077, -.101, .025), .017, .002, ivory);
      }
    }
  }

  function muzzle(studio, parent, pin, skin, dark, visual) {
    // Ink lies on the actual jaw. Sampling each bend keeps the far corner
    // from cutting a straight line through the face when viewed in profile.
    const mouth = Array.from({length:49},(_,i)=>{
      const t=(i-24)/24;
      return pin(t*.192,-.15+.022*t**4-.007*Math.sin(Math.abs(t)*Math.PI),.004);
    });
    studio.line(parent,mouth,.0048,dark);
    const scale = studio.material(studio.darken(skin,.135));
    const glint = studio.material(studio.lighten(skin,.13));
    for (const side of sides) {
      const point=(u,v)=>pin(side*(.078+.022*u),-.065+.010*u+.010*v,.003);
      const rows=[-1,0,1].map(v=>Array.from({length:11},(_,i)=>{
        const u=(i-5)/5;
        return point(u,v*Math.sqrt(1-u*u));
      }));
      if (side<0) rows.reverse();
      studio.patch(parent,rows,dark);
      studio.line(parent,rows[side<0?0:2],.003,glint);
      for (let i=0;i<3;i++) {
        const x=.16+i*.013, y=-.09+i*.032;
        const shape = [[x-.011,y],[x,y-.010],[x+.024,y+.012]];
        studio.line(parent,shape.map(([u,v])=>pin(side*u,v,.003)),.0035,scale);
      }
    }
  }

  function details(studio, parent, form, visual, skin, dark) {
    const {pin, width} = form;
    if (visual.adornment === 'spectacles') {
      const frame = studio.material('#b89a5d', 'metal');
      for (const side of sides) {
        const center = pin(side * .114, .058, .080);
        studio.ring(parent, center, .070, .012, frame, true, .82);
        studio.rod(parent, shift(center, side * .071, .006, 0), [side * .258 * width, .040, .034], .006, .005, frame);
      }
      studio.line(parent, [pin(-.042, .063, .068), pin(0, .089, .069), pin(.042, .063, .068)], .007, frame);
    } else if (visual.adornment === 'earrings') {
      const gold = studio.material('#d1a866', 'metal');
      for (const side of sides) {
        // The dragon wears a stud and hoop at the jaw hinge.
        const root = form.dragon ? pin(side*.198,-.083,.006) :
          [side*.266*width,-.079*form.height,.047];
        studio.ellipsoid(parent,root,[.013,.013,.016],gold);
        studio.ring(parent,shift(root,0,-.026,.006),.028,.009,gold);
      }
    } else if (visual.adornment === 'face-paint') {
      const paint = studio.material(studio.mix(studio.lighten(skin, .34), '#b7dbd5', .27));
      for (const side of sides) {
        studio.line(parent, [pin(side * .121, -.065), pin(side * .177, -.073), pin(side * .213, -.052)], .009, paint);
      }
    }

    if (visual.face_detail === 'freckles') {
      for (const side of sides) {
        for (let i = 0; i < 6; i += 1) {
          studio.ellipsoid(parent, pin(side * (.087 + (i % 3) * .039), -.030 - i / 3 * .025), [.005, .004, .002], dark);
        }
      }
    } else if (['scar', 'crackle'].includes(visual.face_detail)) {
      const crack = visual.face_detail === 'crackle';
      const scar = studio.material(crack ? studio.darken(skin, .26) : studio.lighten(skin, .15));
      studio.line(parent, [pin(-.179, -.023), pin(-.165, -.071), pin(-.138, -.116)], .005, scar);
      if (crack) studio.line(parent, [pin(-.165, -.071), pin(-.116, -.084)], .003, scar);
    }
  }

  function hangingHair(studio, parent, width, style, color, underCover, rim, streak, streakSide) {
    for (const side of sides) {
      if (style === 'long' || style === 'bob') {
        const length = style === 'bob' ? .211 : .321;
        const lower = -length * 1.08;
        const upper = Math.min(length * .92, rim - .018);
        studio.ellipsoid(parent, [side * .206 * width, (upper + lower) * .5, -.071], [.098, (upper - lower) * .5, .130],
          studio.material(color, 'matte', true), -side * .12);
        continue;
      }
      for (let strand = 0; strand < 3; strand += 1) {
        const start = [side * (.222 + strand * .019) * width, Math.min(underCover ? .17 : .222, rim - .050),
          .025 - strand * .053];
        const finish = [side * (.279 + strand * .025) * width, -.351 + strand * .023, .016 - strand * .057];
        const strandColor = streak && side === streakSide && strand === 0 ? streak : color;
        const material = studio.material(studio.lighten(strandColor, strand * .026), 'matte', true);
        for (let i = 0; i < 6; i += 1) {
          const point = between(start, finish, (i + .5) / 6);
          const tuft = shift(point, 0, 0, Math.sin(i * .48) * .024);
          studio.ellipsoid(parent, tuft, [.036 * (1 - i * .07), .080, .036], material, -side * .08);
        }
      }
    }
  }

  function braids(studio, parent, {width, height}, gear, color, streak, streakSide) {
    const materials = [studio.material(studio.darken(color, .22), 'matte', true),
      studio.material(studio.darken(color, .13)), studio.material(color), studio.material(studio.lighten(color, .13))];
    const tie = studio.material('#bb9962', 'metal');
    const taper = (t) => (.34 + .66 * Math.min(1, t / .14)) * (1 - .44 * t)
      * (1 - .92 * Math.max(0, (t - .87) / .13) ** 2);
    const hat = gear.look === 'hat';
    const hood = gear.look === 'hood';
    const helm = gear.look === 'helm';
    const anchor = hat ? .218 : hood || helm ? .159 : .180;
    const depth = hat ? .075 : hood ? .050 : helm ? .021 : -.032;
    const drape = hood ? .172 : hat ? .042 : .068;
    for (const side of sides) {
      const rootX = side * anchor * width;
      let rootY = .225 * height;
      if (hat) {
        const brim = gear.id === 'scarlet-cap' ? .225 : .262;
        rootY = brim * height - .056 * rootX - .008;
      } else if (helm || hood) {
        rootY = (helm ? helmetBrow : .215) * height - .016;
      }
      function center(t) {
        const curve = Math.sin(t * Math.PI);
        return [rootX + side * width * ((.289 - anchor) * t + .052 * curve), blend(rootY, -.378, t),
          blend(depth, .169, t * t) + drape * curve];
      }

      // The three phase-shifted strands cross in front of and behind the center curve.
      const path = Array.from({length: 43}, (_, i) => center(i / 42));
      for (let strand = 0; strand < materials.length; strand += 1) {
        const loops = path.map((point, i) => {
          const t = i / 42;
          const weight = taper(t);
          const phase = 2 * Math.PI * (3.1 * t + (strand - 1) / 3);
          const core = strand === 0;
          const radius = (core ? .021 : .016) * weight;
          const x = point[0] + (core ? 0 : side * .024 * Math.cos(phase) * weight);
          const z = point[2] + (core ? 0 : .017 * Math.sin(2 * phase) * weight);
          return Array.from({length: 8}, (_, j) => {
            const angle = j * Math.PI / 4;
            return [x - radius * Math.sin(angle), point[1], z + radius * Math.cos(angle)];
          });
        });
        const dyed = streak && side === streakSide && strand === 2;
        studio.loft(parent, loops, dyed ? studio.material(streak) : materials[strand]);
      }
      studio.ring(parent, center(.9), .040 * taper(.9) + .004, .010, tie, false);
    }
  }

  function hairstyle(studio, parent, form, visual, color, gear) {
    const style = visual.hair || 'swept';
    if (style === 'bald') return;
    const {width, height, rings, sectionAt} = form;
    const streak = select(streakColors, visual.hair_streak, 'none');
    const part = select(partAngles, visual.hair_part, 'natural');
    const streakSide = part < 0 ? 1 : -1;
    const covered = ['hat','hood','helm'].includes(gear.look);
    const rim = gear.look === 'helm' ? helmetBrow : gear.look === 'hood' ? .215 :
      gear.id === 'scarlet-cap' ? .225 : .262;
    const top = rings.at(-1)[0];
    const swept = style === 'swept', aged = visual.life_stage === 'elder';
    const close = ['cropped','undercut','mohawk'].includes(style);
    const partedLocks = ['swept','bob','long'].includes(style);
    const base = studio.material(color, 'matte', true);
    // Each longitude starts at its own hairline and follows the actual skull.
    // The parted front has a high notch and a longer bang on its sweeping side.
    function surface(angle, t, rise = 0) {
      const c = Math.cos(angle), sn = Math.sin(angle);
      const delta = Math.atan2(Math.sin(angle - part), Math.cos(angle - part));
      const front = Math.max(c, 0);
      const notch = Math.exp(-(delta ** 2) / .052);
      const sweep = .5 + .5 * Math.tanh(delta * (part > 0 ? -3 : 3));
      let line = (.025 + .174 * c + (close ? .065 : 0)) * height;
      if (!close) line += (.050 * notch - .060 * sweep) * front * height;
      if (swept) line += ((covered ? .003 : .035)+.012*Math.cos(5*angle))*front;
      if (partedLocks && !covered) {
        // Divide the hairline into unequal locks and leave a visible part.
        const wave = 4.5*delta + .75*Math.sin(2*delta);
        line -= .022*(.3+.7*front)*Math.max(0,Math.sin(wave))**2;
        if (visual.life_stage === 'elder') line += .027*front*(1-notch);
      }
      let crown = top;
      let volume = close ? .021 : swept ? .050 : .041;
      if (covered) {
        crown = (rim - .005 + (gear.look === 'hood' ? .115 : 0)) * height - (gear.look === 'hat' ? .015 * sn : 0);
        line = Math.min(line, crown - .022);
        volume = gear.look === 'helm' ? .004 : .013;
      }
      const level = blend(line, crown, t);
      const [, w, near, back] = sectionAt(level);
      const cap = covered ? 1 : Math.sqrt(1 - t);
      const depth = volume * cap * (.75 + .37 * sweep - .45 * notch * front);
      const radius = depth + rise;
      const lift = covered ? 0 : (.018 + volume * .68) * Math.sin(t * Math.PI / 2);
      return [(w + radius) * sn, level + lift, (near - back) / 2 + ((near + back) / 2 + radius) * c];
    }
    const count = 56;
    if (style !== 'mohawk') {
      const shell = Array.from({length: 15}, (_, y) => Array.from({length: count}, (_, i) =>
        surface(i * 2 * Math.PI / count, y / 14)));
      studio.loft(parent, shell, base, !covered);
      // Painted tapered locks converge toward the part and wrap with the hair.
      const strokes = [-2.65,-1.92,-1.30,-.83,-.43,.34,.73,1.16,1.78,2.47];
      for (const [index, relative] of strokes.entries()) {
        const dyed = Boolean(streak) && (part <= 0 ? index === 6 : index === 3);
        if ((partedLocks && !covered) || (swept && gear.look === 'hood')) continue;
        const pigment = dyed ? streak : studio.lighten(color, index % 3 === 0 ? .12 : .064);
        const rows = Array.from({length: 13}, (_, i) => {
          const v = i / 12;
          const t = .022 + v * (covered ? .97 : .93);
          const curl = style === 'curly' ? .12 * Math.sin(v * 7) : 0;
          const theta = part + relative * (1 - .50 * t) + curl;
          const brush = (dyed ? .14 : .058) * (.10 + .90 * Math.sin(Math.PI * v) ** .65);
          return [surface(theta - brush,t,.006), surface(theta,t,.007), surface(theta + brush,t,.006)];
        });
        studio.patch(parent, rows, studio.material(pigment));
      }
      if (partedLocks && !covered) {
        // Each lock is a curved ribbon with thickness across its center. The
        // tips fan out from the part and taper at different points on the brow.
        for (const [i, root] of [-2.55,-1.70,-1.05,-.59,-.29,.24,.57,1.06,1.68,2.48].entries()) {
          const bend = Math.sign(root), span = .15+.035*(i%3);
          const end = .002+.018*(i%3), tip = .018+.032*Math.max(0,Math.cos(part+root));
          const rows = Array.from({length:16}, (_,row) => {
            const v = row/15, t = end+(.91-end)*v;
            const envelope = .04+.96*Math.sin(Math.PI*v)**.75;
            const theta = part+root*(1-.65*v)+bend*.31*Math.sin(Math.PI*v);
            return [-1,-.51,0,.51,1].map(u => {
              const bulge = envelope*(1-u*u);
              const point = surface(theta+span*envelope*u,t,.003+.022*bulge);
              point[1] -= tip*(1-v)**4*(1-.35*Math.abs(u));
              return point;
            });
          });
          const dyed = !swept && streak && (part <= 0 ? i === 6 : i === 3);
          const pigment = dyed ? streak : i%3 === 1 ? studio.darken(color,.065) : studio.lighten(color,.025*(i%3));
          studio.patch(parent,rows,studio.material(pigment));
        }
      }
    }
    if (swept && (!covered || gear.look === 'hood')) {
      // Solid locks break up the outline. Retain the forelock inside the hood.
      const mirror = part < 0 ? -1 : 1;
      const guides = [
        [[.18,.15,.115],[.305,.24,.095],[.25,.31,.064],[.07,.39,.055],.046],
        [[-.21,.084,.111],[-.36,.22,.070],[-.25,.315,.087],[.03,.369,.10],.058],
        [[-.28,.194,.108],[-.220,.306,.168],[-.094,.236,.243],[.139,.337,.11],.049],
        [[.25,.237,.124],[.17,.295,.179],[.16,.41,.140],[-.105,.345,.08],.041],
        [[-.14,.414,.025],[-.065,.338,.151],[.163,.51,.029],[.180,.268,.091],.051],
        [[-.215,.117,.107],[-.27,.241,.201],[-.016,.180,.264],[.117,.353,.115],.044],
        [[-.032,.141,.244],[-.138,.300,.272],[.050,.426,.219],[.138,.303,.128],.036],
      ];
      for (const [index,[a,b,c,d,radius]] of guides.entries()) {
        if (covered && index!==5 && index!==6) continue;
        const dyed=index===6&&streak;
        const pigment=dyed ? streak : aged && [0,1,2,5].includes(index) ?
          studio.mix(color,'#c4ac90',.48) : studio.lighten(color,index%2 ? .055 : .12);
        const path=Array.from({length:19},(_,j)=>{
          const t=j/18, u=1-t;
          const p=a.map((v,k)=>u*u*u*v+3*t*u*u*b[k]+3*t*t*u*c[k]+t*t*t*d[k]);
          return [mirror*p[0]*width,(covered ? .159+(p[1]-.141)*.68 : p[1])*height,
            covered ? .218+(p[2]-.21)*.62 : p[2]];
        });
        const tuft=path.map(([x,y,z],j)=>{
          const p=path[Math.max(0,j-1)],q=path[Math.min(18,j+1)];
          const tangent=Math.atan2(q[1]-p[1],q[0]-p[0]);
          const r=radius*(.028+Math.sin(j/18*Math.PI)**.75)*(covered ? .78 : 1);
          return Array.from({length:12},(_,k)=>{
            const angle=k*Math.PI/6, f=r*Math.sin(angle);
            return [x+f*Math.sin(tangent),y-f*Math.cos(tangent),z+.72*r*Math.cos(angle)];
          });
        });
        studio.loft(parent,tuft,studio.material(pigment,'matte',!covered));
        studio.line(parent,tuft.slice(4,13).map(loop=>shift(loop[0],0,0,.0015)),.0022,studio.material(studio.lighten(pigment,.17)));
      }
    }
    if (!covered && style === 'mohawk') {
      for (let i = 0; i < 6; i++) {
        const crest = studio.ellipsoid(parent, [Math.sin(part) * .045, top - .013 + Math.sin(i * .62) * .046,
          .139 - i * .065], [.053, .100 - i * .008, .072],
          studio.material(i < 2 && streak ? streak : color, 'matte', true), -part / 3);
        crest.rotation[0] = -.32;
      }
    } else if (!covered && style === 'curly') {
      for (let i = 0; i < 13; i++) {
        const angle = i * Math.PI * 2 / 13 + part;
        const center = surface(angle, .29 + .043 * Math.cos(i * 3));
        studio.ellipsoid(parent, center, [.061, .064 + .010 * Math.sin(i), .060],
          studio.material(streak && i === 1 ? streak : studio.lighten(color, (i % 3) * .032)), angle * .13);
      }
    } else if (!covered && style === 'bun') {
      studio.ellipsoid(parent, [0, top + .055, -.144], [.124,.112,.115], base);
      studio.ring(parent, [0, top - .012, -.137], .081,.009, studio.material(studio.lighten(color,.14)), false);
    }
    if (['long','locs','bob'].includes(style)) {
      hangingHair(studio, parent, width, style, color, covered, covered ? rim * height : Infinity, streak, streakSide);
      if (style !== 'locs') for (const side of sides) {
        const lower = style === 'long' ? -.345 : -.202;
        const start = Math.min(.207, rim - .043) * height;
        const loops = Array.from({length: 10}, (_, i) => {
          const t = i / 9;
          const bulk = (.42 + .58 * Math.sin(Math.PI * t) ** .6) * (1 - .92 * t ** 4);
          const x = side * (.205 + .061 * Math.sin(t * 2.3)) * width;
          const z = .142 - .035 * t + .025 * Math.sin(t * 4);
          return Array.from({length: 10}, (_, j) => {
            const angle = j * Math.PI / 5;
            return [x - .033 * bulk * Math.sin(angle), blend(start,lower,t), z + .027 * bulk * Math.cos(angle)];
          });
        });
        studio.loft(parent, loops, studio.material(streak && side === streakSide ? streak : studio.lighten(color,.06)));
      }
    }
    if (style === 'braids') braids(studio, parent, form, gear, color, streak, streakSide);
  }

  function helmetDome({rings, width, height, sectionAt}) {
    const brow = helmetBrow * height;
    const [top, , front, back] = rings.at(-1);
    const sections = [sectionAt(brow), ...rings.filter(([y]) => y > brow)];
    // Preserve the head's cross-section and raise the metal crown away from the scalp.
    const dome = sections.map(([y, w, frontDepth, backDepth]) => [y + (y - brow) / (top - brow) * .040,
      w + .026 * width, frontDepth + .024, backDepth + .024]);
    dome.push([top + .052, .003, front, back]);
    return dome;
  }

  function hood(studio, parent, {width, height}, color) {
    // The open face edge and the back of the hood use the same continuous cloth surface.
    const stations = [
      [.276, .354, -.308, .162, .035], [.291, .373, -.326, .174, .035],
      [.341, .428, -.354, .104, .029], [.354, .458, -.365, -.042, .012],
      [.314, .429, -.359, -.188, 0], [.223, .343, -.317, -.265, 0],
      [.104, .176, -.149, -.309, 0], [.002, .025, .021, -.318, 0],
    ];
    const loops = stations.map(([w, crown, hem, depth, fold]) => Array.from({length: 32}, (_, index) => {
      const angle = index * Math.PI / 16;
      const rise = Math.cos(angle);
      const center = (crown + hem) * .5;
      const taper = 1 - .21 * Math.max(0, rise) - .24 * Math.max(0, -rise);
      return [Math.sin(angle) * width * w * taper, (center + (crown - hem) * .5 * rise) * height,
        depth + fold * rise];
    }));
    const lining = [loops[0], ...loops.slice(2).map((loop) => {
      const center = (loop[0][1] + loop[16][1]) * .5;
      return loop.map(([x, y, z]) => [x * .955, blend(y, center, .045), blend(z, -.04, .045)]);
    })].map((loop) => [...loop].reverse());
    studio.loft(parent, lining, studio.material(studio.darken(color, .40)));
    studio.loft(parent, loops.slice(0, 2), studio.material(studio.lighten(color, .17)));
    studio.loft(parent, loops.slice(1), studio.material(color, 'matte', true), true);
  }

  function headwear(studio, parent, form, gear, color) {
    const {width, height} = form;
    const style = gear.look;
    if (!['hood', 'helm', 'hat', 'circlet'].includes(style)) return;
    const cloth = studio.material(color, 'matte', true);
    const seam = studio.material(studio.lighten(color, .25));
    const metal = studio.material(color, 'metal', true);
    if (style === 'hood') {
      hood(studio, parent, form, color);
    } else if (style === 'helm') {
      studio.shell(parent, helmetDome(form), metal);
      for (const side of sides) {
        const cheek = [[side * .228 * width, .176 * height, .167], [side * .304 * width, .126, .133],
          [side * .284 * width, -.174, .137], [side * .226 * width, -.213, .153],
          [side * .214 * width, -.026, .175]];
        if (form.dragon) {
          cheek[0] = [side*.210*width,.164*height,.187];
          cheek[1] = [side*.314*width,.107*height,.116];
          cheek[2] = [side*.299*width,-.165*height,.123];
          cheek[3] = [side*.228*width,-.198*height,.189];
          cheek[4] = [side*.235*width,-.018*height,.203];
        }
        studio.panel(parent, cheek, metal, .112);
        studio.line(parent, [cheek[0], cheek[4], cheek[3]], .007, seam);
      }
      if (form.dragon) {
        const arch = Array.from({length:21},(_,i)=>{
          const u=(i-10)/10;
          return [u*.248*width,(.137+.035*Math.sin(Math.PI*Math.abs(u)))*height,.256-.093*u*u];
        });
        studio.line(parent,arch,.020,metal);
        studio.line(parent,arch.map(p=>shift(p,0,.010,.016)),.006,seam);
        studio.panel(parent,[[0,.193*height,.246],[-.033,.147*height,.256],
          [0,.079*height,.263],[.033,.147*height,.256]],metal,.048);
        return;
      }
      studio.ellipsoid(parent, [0, .162 * height, .178], [.261 * width, .034, .067], metal);
      studio.ellipsoid(parent, [0, .106 * height, .211], [.021, .053, .036], metal);
    } else if (style === 'hat') {
      const cap = gear.id === 'scarlet-cap';
      const brim = (cap ? .225 : .262) * height;
      studio.ellipsoid(parent, [0, brim, .010], [(cap ? .334 : .431) * width, .029, cap ? .316 : .338], cloth, -.056);
      studio.shell(parent, [[brim, .273 * width, .240, .240], [brim + .052, .255 * width, .232, .221],
        [brim + (cap ? .131 : .200), .171 * width, .171, .152],
        [brim + (cap ? .146 : .241), .005, .018, .002]], cloth);
      // Match the taper and keep the band outside the crown throughout the orbit.
      studio.shell(parent, [[brim + .018, .272 * width, .245, .242], [brim + .046, .262 * width, .240, .230]], seam);
    } else {
      const band = studio.ring(parent, [0, .158 * height, 0], .251 * width, .030, metal, false, .94);
      band.rotation[2] = .045;
      studio.ellipsoid(parent, [0, .170 * height, .251], [.036, .056, .022], studio.material('#4daea6', 'gem'));
    }
  }

  function build(studio, head, visual = {}, gear = {}, tone = '#706a66', scale = 1) {
    const race = visual.race || 'human';
    const form = landmarks(visual);
    const skin = select(skinColors, visual.skin, 'tawny');
    const hair = select(hairColors, visual.hair_color, 'chestnut');
    const parts = studio.group(head, [0, 0, 0], [0, 0, 0], [scale, scale, scale]);
    studio.loft(parts, form.sculpt, studio.material(skin, 'matte', true));
    if (!['hood','helm'].includes(gear.look) && !form.dragon) ears(studio,parts,form,race,skin);
    if (!['hood','helm'].includes(gear.look) || (form.dragon && gear.look==='helm')) {
      horns(studio, parts, race);
    }
    hairstyle(studio, parts, form, visual, hair, gear);

    const dark = studio.material(studio.mix(studio.darken(skin, .52), '#292130', .32));
    if (!form.dragon) facePlanes(studio, parts, form.pin, visual, skin);
    eyes(studio, parts, form.pin, visual, hair, dark, skin);
    if (race === 'dragonborn') muzzle(studio, parts, form.pin, skin, dark, visual);
    else noseAndMouth(studio, parts, form.pin, skin, dark, visual);
    details(studio, parts, form, visual, skin, dark);
    headwear(studio, parts, form, gear, tone);
  }

  window.BrackenreachMeshHead = Object.freeze({build, SKIN: skinColors});
})();
